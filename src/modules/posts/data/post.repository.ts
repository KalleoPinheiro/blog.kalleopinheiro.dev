import { eq } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { type PostRow, posts } from "@/modules/shared/database/schema/posts";
import type {
  CreatePostInput,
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
