import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/modules/shared/database/schema";
import { seedPostgres } from "@/modules/shared/database/seed";

/**
 * Operational entrypoint for `pnpm db:seed`. Opens a dedicated (non-singleton)
 * connection, runs the idempotent seed, and closes the pool so the process
 * exits cleanly. The reusable logic lives in `seedPostgres` (unit-tested).
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required to seed the database.");
  }

  const sql = postgres(url, { max: 1 });
  const db = drizzle(sql, { schema });
  try {
    await seedPostgres(db);
    console.log("✓ Database seeded.");
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
