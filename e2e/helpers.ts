import type { APIResponse, Page } from "@playwright/test";
import { Pool } from "pg";
import { hashPassword } from "../src/modules/auth/services/password";
import { CURATED_POSTS } from "../src/modules/posts/data/seed-posts";

/**
 * Every table the app writes to (persistence.md / docs/cms.md). Truncated in
 * one statement between tests so each spec starts from a clean, admin-only
 * database — no in-memory adapter exists anymore, every test runs against the
 * real Postgres pointed to by `DATABASE_URL`.
 */
const TABLES = [
  "posts",
  "users",
  "raw_items",
  "proposals",
  "drafts",
  "push_subscriptions",
  "idempotency_keys",
  "login_attempts",
  "routine_health",
  "cms_documents",
  "cms_versions",
  "cms_globals",
] as const;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name} to run the E2E suite (see e2e/helpers.ts).`);
  }
  return value;
}

/** Inserts the blog-admin user with a scrypt hash, mirroring seed-postgres.ts. */
async function seedBlogAdmin(pool: Pool): Promise<void> {
  const email = requireEnv("AUTH_ADMIN_EMAIL");
  const password = requireEnv("AUTH_ADMIN_PASSWORD");
  const name = process.env.AUTH_ADMIN_NAME ?? "Admin";
  await pool.query(
    `INSERT INTO users (email, name, role, password_hash) VALUES ($1, $2, 'admin', $3)`,
    [email, name, hashPassword(password)],
  );
}

/**
 * TRUNCATEs every table and re-seeds the blog admin and the curated posts. Call
 * from `beforeEach` so exception scenarios (uniqueness, lockout counters, …)
 * always start from a known, isolated state — Playwright runs this suite with
 * `workers: 1` against one shared database, so tests never race each other.
 */
export async function resetDatabase(): Promise<void> {
  const pool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
  try {
    await pool.query(
      `TRUNCATE TABLE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`,
    );
    await seedBlogAdmin(pool);
    await seedPosts(pool);
  } finally {
    await pool.end();
  }
}

/**
 * Inserts the curated posts so the public blog always has something to render.
 *
 * Called from `resetDatabase` rather than from individual specs on purpose: the
 * homepage listing goes through `unstable_cache` (`revalidate: 3600`), so the
 * first render of the run fixes what every later test sees. If some specs
 * started from an empty `posts` table, whichever ran first would poison that
 * cache with an empty list for the rest of the suite. Seeding on every reset
 * keeps the cached value correct no matter the order.
 */
async function seedPosts(pool: Pool): Promise<void> {
  for (const post of CURATED_POSTS) {
    await pool.query(
      `INSERT INTO posts (slug, category, title, excerpt, date, read_min, author, featured, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        post.slug,
        post.category,
        post.title,
        post.excerpt,
        post.date,
        post.readMin,
        post.author,
        post.featured ?? false,
        post.tags,
      ],
    );
  }
}

/** Blog admin credentials, read from the same env the seed and dev server use. */
export function adminCredentials(): { email: string; password: string } {
  return {
    email: requireEnv("AUTH_ADMIN_EMAIL"),
    password: requireEnv("AUTH_ADMIN_PASSWORD"),
  };
}

/**
 * Logs into the blog admin via the real `/login` form (server action): fills
 * the `name="email"`/`name="password"` inputs, submits, and waits for the
 * `/admin` redirect. The session cookie this sets is shared with
 * `page.request`, so CMS REST calls made afterwards via `page.request` act as
 * the `_admin` super-actor (see cms.config.ts `isAdmin`).
 */
export async function loginAsBlogAdmin(page: Page): Promise<void> {
  const { email, password } = adminCredentials();
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/admin");
}

export interface JsonResponse<T = unknown> {
  readonly status: number;
  readonly body: {
    readonly success: boolean;
    readonly data?: T;
    readonly error?: {
      readonly message: string;
      readonly issues?: ReadonlyArray<{ path: string; message: string }>;
    };
  };
}

/** Parses the shared `{ success, data | error }` CMS/API JSON envelope. */
export async function asJson<T = unknown>(
  response: APIResponse,
): Promise<JsonResponse<T>> {
  return { status: response.status(), body: await response.json() };
}

/** Locates the input/textarea/select rendered for a scalar CMS admin field. */
export function fieldControl(page: Page, fieldName: string) {
  const escaped = fieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const label = page
    .locator("span")
    .filter({ hasText: new RegExp(`^${escaped}(\\s|$)`) })
    .first();
  return label.locator(
    "xpath=following-sibling::*[self::input or self::textarea or self::select][1]",
  );
}

/** Locates a checkbox field by its (label-less) adjacent span text. */
export function checkboxControl(page: Page, fieldName: string) {
  return page
    .locator("div")
    .filter({ has: page.getByText(fieldName, { exact: true }) })
    .locator('input[type="checkbox"]')
    .first();
}
