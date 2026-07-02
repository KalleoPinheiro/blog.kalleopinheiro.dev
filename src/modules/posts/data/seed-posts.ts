import { createHash } from "node:crypto";
import type { Post, PostContent } from "../domain/post.types";

/**
 * Curated, real editorial content (Portuguese). This is the authoritative seed
 * the blog displays; generated mocks (see post.mock.ts) only pad the listing.
 */
export const CURATED_POSTS: PostContent[] = [
  {
    slug: "rsc-mental-model",
    category: "dev",
    title: "Um modelo mental honesto sobre React Server Components",
    excerpt:
      'RSC não é só "renderizar no servidor". É uma fronteira nova entre dados, UI e cache — e a maioria dos tutoriais ainda explica como se fosse SSR clássico.',
    date: "12 Mai 2026",
    readMin: 11,
    author: "Kalleo Pinheiro",
    featured: true,
    tags: ["React", "Next.js", "Performance"],
  },
  {
    slug: "prompt-as-code",
    category: "prompt",
    title: "Prompt como código: versionando intenções, não strings",
    excerpt:
      "Como tratar prompts como um artefato de software de primeira classe — com tipos, testes e CI/CD.",
    date: "06 Mai 2026",
    readMin: 8,
    author: "Kalleo Pinheiro",
    tags: ["LLM", "DX"],
  },
  {
    slug: "ts-narrowing",
    category: "ts",
    title: "O ponto onde o TypeScript desiste de te ajudar",
    excerpt:
      "Narrowing, control-flow analysis e os 4 padrões que confundem o compilador silenciosamente.",
    date: "28 Abr 2026",
    readMin: 6,
    author: "Kalleo Pinheiro",
    tags: ["TypeScript"],
  },
  {
    slug: "event-driven",
    category: "arch",
    title: 'Event-driven sem cair na armadilha do "tudo é assíncrono"',
    excerpt:
      "Quando faz sentido um event bus, quando você só queria uma função, e como medir a diferença.",
    date: "21 Abr 2026",
    readMin: 14,
    author: "Kalleo Pinheiro",
    tags: ["Backend", "Sistemas"],
  },
  {
    slug: "rag-eval",
    category: "ia",
    title: "Avaliando RAG: por que sua métrica de retrieval está mentindo",
    excerpt:
      "Recall@k não conta a história toda. Como construir uma eval suite que pega regressões reais.",
    date: "14 Abr 2026",
    readMin: 9,
    author: "Kalleo Pinheiro",
    tags: ["RAG", "Eval"],
  },
  {
    slug: "css-cascade",
    category: "dev",
    title: "A nova cascata: @layer, :where() e o fim das specificity wars",
    excerpt:
      "CSS finalmente nos deu ferramentas para escrever estilos previsíveis sem !important.",
    date: "02 Abr 2026",
    readMin: 7,
    author: "Kalleo Pinheiro",
    tags: ["CSS"],
  },
];

const SEED_BASE_TIME_MS = Date.UTC(2026, 4, 12, 10, 0, 0);
const ONE_DAY_MS = 86_400_000;

/**
 * Derives a deterministic, RFC-valid UUID (version 5, variant 8–b) from a seed
 * string. Stable across builds, so seeded ids never change between runs.
 */
export function deterministicUuid(seed: string): string {
  const hash = createHash("sha1").update(seed).digest("hex");
  const version = `5${hash.slice(13, 16)}`;
  const variant = ((Number.parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${version}-${variant}${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/**
 * Promotes editable content into a fully persisted Post entity, assigning a
 * deterministic id and audit timestamps so seeds are reproducible.
 */
export function toPost(content: PostContent, index: number): Post {
  const timestamp = new Date(
    SEED_BASE_TIME_MS - index * ONE_DAY_MS,
  ).toISOString();
  return {
    ...content,
    id: deterministicUuid(content.slug),
    linkedinCrossPostedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
