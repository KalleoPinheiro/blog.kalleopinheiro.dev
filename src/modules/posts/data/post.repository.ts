import type {
  CreatePostInput,
  Post,
  UpdatePostInput,
} from "../domain/post.types";
import { seedPosts } from "./post.mock";
import { CURATED_POSTS, toPost } from "./seed-posts";

/**
 * Persistence contract for Posts. Consumers depend on this abstraction (DIP),
 * never on a concrete store, which keeps the controller trivially testable.
 */
export interface PostRepository {
  findAll(): Post[];
  findById(id: string): Post | undefined;
  findBySlug(slug: string): Post | undefined;
  create(input: CreatePostInput): Post;
  update(id: string, patch: UpdatePostInput): Post | undefined;
  remove(id: string): boolean;
}

/** In-memory implementation backed by a Map. No database at this stage. */
export class InMemoryPostRepository implements PostRepository {
  private readonly store = new Map<string, Post>();

  constructor(initialPosts: ReadonlyArray<Post> = []) {
    for (const post of initialPosts) {
      this.store.set(post.id, post);
    }
  }

  findAll(): Post[] {
    return Array.from(this.store.values());
  }

  findById(id: string): Post | undefined {
    return this.store.get(id);
  }

  findBySlug(slug: string): Post | undefined {
    return this.findAll().find((post) => post.slug === slug);
  }

  create(input: CreatePostInput): Post {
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

  update(id: string, patch: UpdatePostInput): Post | undefined {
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

  remove(id: string): boolean {
    return this.store.delete(id);
  }
}

const FAKER_EXTRAS = 6;
let singleton: PostRepository | undefined;

/**
 * Returns the process-wide repository singleton, lazily seeded with the curated
 * posts (authoritative content) plus a few faker mocks for listing volume.
 * Faker extras are never featured, so the curated featured post stays canonical.
 */
export function getPostRepository(): PostRepository {
  if (!singleton) {
    const curated = CURATED_POSTS.map(toPost);
    const extras = seedPosts(FAKER_EXTRAS).map((post) => ({
      ...post,
      featured: false,
    }));
    singleton = new InMemoryPostRepository([...curated, ...extras]);
  }
  return singleton;
}
