import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/modules/shared/database/schema";
import { seedPostgres } from "@/modules/shared/database/seed-postgres";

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

  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    await seedPostgres(db);
    console.log("✓ Database seeded.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
