import { and, arrayContains, eq, ilike, ne, or } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { type PostRow, posts } from "@/modules/shared/database/schema/posts";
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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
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

/** Returns the Posts repository (Postgres, the only adapter — spec §7). */
export function getPostRepository(): PostRepository {
  return new PostgresPostRepository(getDb());
}
