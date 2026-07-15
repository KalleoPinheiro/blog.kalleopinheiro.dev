import type { User } from "@/modules/auth/domain/auth.types";
import { hashPassword } from "@/modules/auth/services/password";
import { deterministicUuid } from "@/modules/posts/data/seed-posts";
import type { Database } from "./client";
import { users as usersTable } from "./schema/users";

/**
 * Builds the admin user from env, with stable ids via `deterministicUuid` so
 * reseeds are idempotent across reruns.
 */
function buildAdminUser(): User {
  const email = process.env.AUTH_ADMIN_EMAIL ?? "admin@blog.dev";
  return {
    id: deterministicUuid(`user:${email}`),
    email,
    name: process.env.AUTH_ADMIN_NAME ?? "Admin",
    role: "admin",
    passwordHash: hashPassword(process.env.AUTH_ADMIN_PASSWORD ?? "admin123"),
  };
}

/**
 * Idempotently seeds Postgres with the admin user only. `ON CONFLICT DO
 * NOTHING` on the stable seed id makes reruns safe in any environment (local,
 * CI, prod).
 *
 * Refuses to seed a real database with the demo admin defaults: explicit
 * `AUTH_ADMIN_EMAIL`/`AUTH_ADMIN_PASSWORD` are required.
 */
export async function seedPostgres(db: Database): Promise<void> {
  if (!process.env.AUTH_ADMIN_EMAIL || !process.env.AUTH_ADMIN_PASSWORD) {
    throw new Error(
      "AUTH_ADMIN_EMAIL and AUTH_ADMIN_PASSWORD must be set to seed Postgres " +
        "(refusing to persist the default admin credentials).",
    );
  }

  await db.insert(usersTable).values([buildAdminUser()]).onConflictDoNothing();
}
