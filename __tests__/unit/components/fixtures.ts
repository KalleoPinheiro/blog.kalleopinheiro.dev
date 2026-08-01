import type { Post } from "@/lib/posts";

/**
 * Post mínimo válido para os testes de componente. Sobrescreva só o campo que
 * o teste realmente exercita — assim uma mudança no schema quebra num lugar só.
 */
export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    slug: "rsc-mental-model",
    category: "dev",
    title: "Um modelo mental honesto para RSC",
    excerpt: "RSC não é só renderizar no servidor.",
    date: "12 Mai 2026",
    readMin: 11,
    author: "Kalleo Pinheiro",
    tags: ["React", "Next.js"],
    ...overrides,
  };
}
