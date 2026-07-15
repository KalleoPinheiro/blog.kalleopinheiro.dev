import { categoryKeySchema } from "../domain/post.schema";
import type { Post } from "../domain/post.types";
import { deterministicUuid } from "./seed-posts";

const CATEGORY_KEYS = categoryKeySchema.options;

const TITLE_WORDS = [
  "Notas sobre",
  "Um mergulho em",
  "Repensando",
  "Bastidores de",
  "Lições de",
  "O estado de",
] as const;

const TOPICS = [
  "arquitetura de dados",
  "renderização no servidor",
  "testes de integração",
  "pipelines de IA",
  "design de APIs",
  "performance no front-end",
] as const;

const TAG_POOL = [
  "React",
  "Next.js",
  "TypeScript",
  "LLM",
  "RAG",
  "CSS",
  "Backend",
] as const;

const AUTHOR_POOL = ["Kalleo Pinheiro", "Equipe do Blog"] as const;

const ONE_DAY_MS = 86_400_000;

/** Deterministic PRNG (mulberry32) — same seed, same sequence, no dependency. */
function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, options: readonly T[]): T {
  return options[Math.floor(rand() * options.length)];
}

function pickMany<T>(rand: () => number, options: readonly T[]): T[] {
  return options.filter(() => rand() < 0.4).slice(0, 3);
}

/**
 * Builds one Post using the given random source — `Math.random` for a
 * standalone {@link createMockPost} call, or a seeded {@link mulberry32}
 * generator for a reproducible {@link seedPosts} batch. No dependency on
 * faker (spec S4): faker used to ship in the production bundle via the
 * repository → seed → mock import chain the in-memory adapter pulled in.
 */
function buildPost(rand: () => number, overrides: Partial<Post>): Post {
  const daysAgo = Math.floor(rand() * 365);
  const createdAt = new Date(Date.now() - daysAgo * ONE_DAY_MS);
  const updatedAt = new Date(
    createdAt.getTime() + Math.floor(rand() * daysAgo) * ONE_DAY_MS,
  );
  const topic = pick(rand, TOPICS);
  const title = `${pick(rand, TITLE_WORDS)} ${topic}`;
  const slugSuffix = Math.floor(rand() * 1_000_000).toString(36);
  const tags = pickMany(rand, TAG_POOL);
  const topicSlug = topic
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return {
    id: crypto.randomUUID(),
    slug: `${topicSlug}-${slugSuffix}`,
    category: pick(rand, CATEGORY_KEYS),
    title,
    excerpt: `${title} — um resumo gerado para preencher a listagem.`,
    date: createdAt.toLocaleDateString("pt-BR"),
    readMin: 3 + Math.floor(rand() * 17),
    author: pick(rand, AUTHOR_POOL),
    featured: rand() < 0.2,
    tags: tags.length > 0 ? tags : [TAG_POOL[0]],
    linkedinCrossPostedAt: null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    ...overrides,
  };
}

/**
 * Builds a single, schema-valid mock Post. Any field can be overridden to
 * craft deterministic fixtures in tests.
 */
export function createMockPost(overrides: Partial<Post> = {}): Post {
  return buildPost(Math.random, overrides);
}

/**
 * Generates a deterministic list of mock Posts. Seeding keeps repository
 * contents stable across module reloads within a single process.
 */
export function seedPosts(count: number, seed = 42): Post[] {
  const rand = mulberry32(seed);
  return Array.from({ length: count }, (_, index) =>
    buildPost(rand, { id: deterministicUuid(`mock-post:${seed}:${index}`) }),
  );
}
