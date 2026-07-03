import type { User } from "@/modules/auth/domain/auth.types";
import { hashPassword } from "@/modules/auth/services/password";
import { seedPosts } from "@/modules/posts/data/post.mock";
import {
  CURATED_POSTS,
  deterministicUuid,
  toPost,
} from "@/modules/posts/data/seed-posts";
import type { Post } from "@/modules/posts/domain/post.types";
import type { Database } from "./client";
import type { InMemoryDatabase } from "./in-memory-database";
import { users as usersTable } from "./schema/users";

const GENERATED_EXTRAS = 6;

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

/** Seed payload: the single source of seed data shared by every backend. */
export interface SeedData {
  readonly posts: Post[];
  readonly users: User[];
}

/**
 * Builds the seed data once (curated posts promoted to entities, a few generated
 * posts for volume, and the admin user). Stable ids via `deterministicUuid`
 * keep reseeds idempotent across backends and reruns.
 */
export function buildSeedData(): SeedData {
  const curated = CURATED_POSTS.map(toPost);
  const extras = seedPosts(GENERATED_EXTRAS).map((post) => ({
    ...post,
    featured: false,
  }));
  return { posts: [...curated, ...extras], users: [buildAdminUser()] };
}

/** Populates the in-memory database (unit tests / explicit in-memory mode). */
export function seedDatabase(database: InMemoryDatabase): void {
  const { posts, users } = buildSeedData();
  for (const post of posts) {
    database.posts.set(post.id, post);
  }
  for (const user of users) {
    database.users.set(user.id, user);
  }
}

/**
 * Idempotently seeds Postgres with the admin user only — sample posts stay
 * exclusive to the in-memory store (`seedDatabase`); real databases get their
 * content through the curation pipeline. `ON CONFLICT DO NOTHING` on the
 * stable seed id makes reruns safe in any environment (local, CI, prod).
 *
 * Refuses to seed a real database with the demo admin defaults: explicit
 * `AUTH_ADMIN_EMAIL`/`AUTH_ADMIN_PASSWORD` are required here (unlike the
 * ephemeral in-memory store, where the defaults are an intentional convenience).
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
