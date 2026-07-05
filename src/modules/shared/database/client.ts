import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { logger } from "@/modules/shared/logging/logger";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

/**
 * A transaction handle as passed to the `getDb().transaction()` callback,
 * extracted from the client itself. Repositories accept this alongside the root
 * client (see {@link DatabaseExecutor}) so they can run inside a transaction
 * without an unsafe cast.
 */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** What a Postgres repository runs against: the root client or a transaction. */
export type DatabaseExecutor = Database | Transaction;

let db: Database | undefined;

/**
 * Returns the process-wide Drizzle client over the node-postgres (`pg`) pool,
 * created once from `DATABASE_URL`.
 *
 * A missing `DATABASE_URL` is a fatal misconfiguration — there is **no silent
 * fallback** to an ephemeral store. The in-memory adapter is reachable only via
 * the repository factories in explicit test mode (see persistence.md §7).
 *
 * `pg` (not postgres.js) is deliberate: postgres.js pipelines concurrent
 * queries over a single connection, which Supabase's transaction-mode pooler
 * (Supavisor, port 6543) mishandles — responses get cross-wired between
 * queries or never arrive (porsager/postgres#970). Combined with Drizzle's
 * positional row mapping that silently corrupted entities in production.
 * `pg` runs one query per connection at a time and never uses named prepared
 * statements unless asked, the canonical safe client behind a transaction-mode
 * pooler. See persistence.md §8.
 */
export function getDb(): Database {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is required to connect to Postgres. Set it in your " +
          "environment (see .env.example). The in-memory adapter is only " +
          "available in explicit test mode (NODE_ENV=test or USE_IN_MEMORY=true).",
      );
    }
    const pool = new Pool({
      connectionString: url,
      // /admin/curation issues 4 queries in parallel; max: 1 would serialize
      // every concurrent query of the invocation behind one connection.
      max: 5,
      // Fail fast instead of hanging the function until the platform's
      // request cap (the production /login 504 hung for 300s on a dead
      // connection). All values are milliseconds. `statement_timeout` is
      // deliberately not set here: `pg` sends it as a startup-packet GUC,
      // which Supavisor's transaction mode does not reliably preserve across
      // backend reassignment — `query_timeout` is enforced client-side by
      // `pg` itself and needs no pooler cooperation.
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      query_timeout: 15_000,
      keepAlive: true,
      // Let an idle serverless invocation exit instead of being held open by
      // pooled sockets.
      allowExitOnIdle: true,
    });
    // A pooled idle connection emits `error` when the backend drops it
    // (network blip, Supavisor recycling a socket); pg.Pool is an
    // EventEmitter, so an unhandled `error` event would crash the process.
    pool.on("error", (err) => {
      logger.error(
        { scope: "database", err },
        "unexpected error on idle pg client",
      );
    });
    db = drizzle(pool, { schema });
  }
  return db;
}
