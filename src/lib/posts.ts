import type { AccentName } from "@still-void/ui";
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
  /**
   * Nome do acento no design system, não uma string CSS. Quem resolve para uma
   * cor concreta é o `resolveCategoryColor` da lib, dentro do `CategoryPill` —
   * assim a correção de contraste que a lib fizer vale aqui de graça.
   */
  color: AccentName;
}

export const CATEGORIES: Record<CategoryKey, Category> = {
  ia: { label: "IA", color: "violet" },
  prompt: { label: "Prompt Eng.", color: "violet" },
  dev: { label: "Dev", color: "mint" },
  arch: { label: "Arquitetura", color: "amber" },
  ts: { label: "TypeScript", color: "cyan" },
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
