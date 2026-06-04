import { getDatabase } from "@/modules/shared/database/in-memory-database";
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
}

/** Returns the Posts repository bound to the local database's posts table. */
export function getPostRepository(): PostRepository {
  return new InMemoryPostRepository(getDatabase().posts);
}
