import { and, arrayContains, eq, ilike, ne, or } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { type PostRow, posts } from "@/modules/shared/database/schema/posts";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";
import type {
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

/**
 * Persistence contract for Posts. Async (Promise-returning) so a future
 * Postgres adapter can implement the same port without touching consumers (DIP).
 */
export interface PostRepository {
  findAll(): Promise<Post[]>;
  findById(id: string): Promise<Post | undefined>;
  findBySlug(slug: string): Promise<Post | undefined>;
  /**
   * Filters (category/tag/q) and pagination (limit/offset) pushed down to
   * the adapter (P3, Fase 9) — never `findAll()` + in-memory filtering.
   */
  findMany(query: ListPostsQuery): Promise<Post[]>;
  /**
   * Posts related to `slug` (excludes it and any `featured` post), capped at
   * `limit` (P2, Fase 9) — avoids fetching every post to render 2 links.
   */
  findRelated(slug: string, limit: number): Promise<Post[]>;
  create(input: CreatePostInput): Promise<Post>;
  update(id: string, patch: UpdatePostInput): Promise<Post | undefined>;
  remove(id: string): Promise<boolean>;
  /**
   * Marks the Post as cross-posted to LinkedIn (Fase 5, B6) — keyed by Post,
   * so a retry never reposts. Not part of `UpdatePostInput`: it is
   * server-managed, never author-editable.
   */
  markLinkedInCrossPosted(id: string): Promise<Post | undefined>;
}

function matchesCategory(
  post: Post,
  category: ListPostsQuery["category"],
): boolean {
  return category === undefined || post.category === category;
}

function matchesTag(post: Post, tag: ListPostsQuery["tag"]): boolean {
  return tag === undefined || post.tags.includes(tag);
}

function matchesSearch(post: Post, q: ListPostsQuery["q"]): boolean {
  if (q === undefined) {
    return true;
  }
  const needle = q.toLowerCase();
  return (
    post.title.toLowerCase().includes(needle) ||
    post.excerpt.toLowerCase().includes(needle)
  );
}

function paginate(list: Post[], query: ListPostsQuery): Post[] {
  const start = query.offset ?? 0;
  const end = query.limit === undefined ? undefined : start + query.limit;
  return list.slice(start, end);
}

/** In-memory adapter backed by a Map (one of the database "tables"). */
export class InMemoryPostRepository implements PostRepository {
  constructor(private readonly store: Map<string, Post>) {}

  async findAll(): Promise<Post[]> {
    return Array.from(this.store.values());
  }

  async findById(id: string): Promise<Post | undefined> {
    return this.store.get(id);
  }

  async findBySlug(slug: string): Promise<Post | undefined> {
    return Array.from(this.store.values()).find((post) => post.slug === slug);
  }

  async findMany(query: ListPostsQuery): Promise<Post[]> {
    const filtered = Array.from(this.store.values()).filter(
      (post) =>
        matchesCategory(post, query.category) &&
        matchesTag(post, query.tag) &&
        matchesSearch(post, query.q),
    );
    return paginate(filtered, query);
  }

  async findRelated(slug: string, limit: number): Promise<Post[]> {
    return Array.from(this.store.values())
      .filter((post) => post.slug !== slug && !post.featured)
      .slice(0, limit);
  }

  async create(input: CreatePostInput): Promise<Post> {
    const now = new Date().toISOString();
    const post: Post = {
      ...input,
      id: crypto.randomUUID(),
      linkedinCrossPostedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(post.id, post);
    return post;
  }

  async update(id: string, patch: UpdatePostInput): Promise<Post | undefined> {
    const existing = this.store.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Post = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.store.delete(id);
  }

  async markLinkedInCrossPosted(id: string): Promise<Post | undefined> {
    const existing = this.store.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Post = {
      ...existing,
      linkedinCrossPostedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }
}

/** Maps a persisted Postgres row to the `Post` domain entity (timestamps → ISO). */
export function toPostEntity(row: PostRow): Post {
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    title: row.title,
    excerpt: row.excerpt,
    date: row.date,
    readMin: row.readMin,
    author: row.author,
    featured: row.featured,
    coverImageUrl: row.coverImageUrl,
    tags: row.tags,
    linkedinCrossPostedAt: row.linkedinCrossPostedAt?.toISOString() ?? null,
    createdAt:
      row.createdAt?.toISOString() ??
      logMissingTimestamp("Post", row.id, "createdAt"),
    updatedAt:
      row.updatedAt?.toISOString() ??
      logMissingTimestamp("Post", row.id, "updatedAt"),
  };
}

/** Postgres adapter backed by Drizzle. Implements the same async port (DIP). */
export class PostgresPostRepository implements PostRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async findAll(): Promise<Post[]> {
    const rows = await this.db.select().from(posts);
    return rows.map(toPostEntity);
  }

  async findById(id: string): Promise<Post | undefined> {
    const rows = await this.db.select().from(posts).where(eq(posts.id, id));
    return rows[0] ? toPostEntity(rows[0]) : undefined;
  }

  async findBySlug(slug: string): Promise<Post | undefined> {
    const rows = await this.db.select().from(posts).where(eq(posts.slug, slug));
    return rows[0] ? toPostEntity(rows[0]) : undefined;
  }

  async findMany(query: ListPostsQuery): Promise<Post[]> {
    const conditions = [];
    if (query.category !== undefined) {
      conditions.push(eq(posts.category, query.category));
    }
    if (query.tag !== undefined) {
      conditions.push(arrayContains(posts.tags, [query.tag]));
    }
    if (query.q !== undefined) {
      const needle = `%${query.q}%`;
      conditions.push(
        or(ilike(posts.title, needle), ilike(posts.excerpt, needle)),
      );
    }

    let builder = this.db.select().from(posts).$dynamic();
    if (conditions.length > 0) {
      builder = builder.where(and(...conditions));
    }
    if (query.limit !== undefined) {
      builder = builder.limit(query.limit);
    }
    if (query.offset !== undefined) {
      builder = builder.offset(query.offset);
    }

    const rows = await builder;
    return rows.map(toPostEntity);
  }

  async findRelated(slug: string, limit: number): Promise<Post[]> {
    const rows = await this.db
      .select()
      .from(posts)
      .where(and(ne(posts.slug, slug), eq(posts.featured, false)))
      .limit(limit);
    return rows.map(toPostEntity);
  }

  async create(input: CreatePostInput): Promise<Post> {
    const rows = await this.db.insert(posts).values(input).returning();
    return toPostEntity(rows[0]);
  }

  async update(id: string, patch: UpdatePostInput): Promise<Post | undefined> {
    const rows = await this.db
      .update(posts)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(posts.id, id))
      .returning();
    return rows[0] ? toPostEntity(rows[0]) : undefined;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(posts)
      .where(eq(posts.id, id))
      .returning({ id: posts.id });
    return rows.length > 0;
  }

  async markLinkedInCrossPosted(id: string): Promise<Post | undefined> {
    const rows = await this.db
      .update(posts)
      .set({ linkedinCrossPostedAt: new Date(), updatedAt: new Date() })
      .where(eq(posts.id, id))
      .returning();
    return rows[0] ? toPostEntity(rows[0]) : undefined;
  }
}

/**
 * Returns the Posts repository for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getPostRepository(): PostRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresPostRepository(getDb());
  }
  return new InMemoryPostRepository(getDatabase().posts);
}
