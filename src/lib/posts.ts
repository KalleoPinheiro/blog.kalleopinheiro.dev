import type {
  CategoryKey,
  PostContent,
} from "@/modules/posts/domain/post.types";

// The canonical Post model now lives in the posts domain module (zod schema).
// The UI works with the editable content shape (no server-managed id/timestamps).
export type { CategoryKey };
export type Post = PostContent;

export interface Category {
  label: string;
  color: string;
}

export const CATEGORIES: Record<CategoryKey, Category> = {
  ia: { label: "IA", color: "var(--accent-violet)" },
  prompt: { label: "Prompt Eng.", color: "var(--accent-violet)" },
  dev: { label: "Dev", color: "var(--accent-mint)" },
  arch: { label: "Arquitetura", color: "var(--accent-amber)" },
  ts: { label: "TypeScript", color: "var(--accent-cyan)" },
};

export const POSTS: Post[] = [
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

export interface TocItem {
  id: string;
  label: string;
}

export const RSC_TOC: TocItem[] = [
  { id: "sec-intro", label: "Por que outro post sobre RSC?" },
  { id: "sec-fronteira", label: "A fronteira server/client" },
  { id: "sec-dados", label: "Dados ficam onde nasceram" },
  { id: "sec-cache", label: "Cache: o componente esquecido" },
  { id: "sec-quando", label: "Quando NÃO usar RSC" },
  { id: "sec-fim", label: "Conclusão" },
];

export function getPostBySlug(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}

export const TAGS: string[] = [
  "React",
  "Next.js",
  "TypeScript",
  "LLM",
  "RAG",
  "Eval",
  "CSS",
  "Sistemas",
  "DX",
  "Performance",
  "Prompt",
];
