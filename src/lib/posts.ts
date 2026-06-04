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
