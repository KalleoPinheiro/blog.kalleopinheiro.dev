import type { User } from "@/modules/auth/domain/auth.types";
import { hashPassword } from "@/modules/auth/services/password";
import { seedPosts } from "@/modules/posts/data/post.mock";
import {
  CURATED_POSTS,
  deterministicUuid,
  toPost,
} from "@/modules/posts/data/seed-posts";
import type { InMemoryDatabase } from "./in-memory-database";

const FAKER_EXTRAS = 6;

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
 * Populates the in-memory database with the data that used to be mocked inline:
 * curated posts (promoted to entities), a few faker posts for volume, and the
 * admin user. This is the single source of seed data for the local database.
 */
export function seedDatabase(database: InMemoryDatabase): void {
  const curated = CURATED_POSTS.map(toPost);
  const extras = seedPosts(FAKER_EXTRAS).map((post) => ({
    ...post,
    featured: false,
  }));
  for (const post of [...curated, ...extras]) {
    database.posts.set(post.id, post);
  }

  const admin = buildAdminUser();
  database.users.set(admin.id, admin);
}
