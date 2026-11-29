import type { AccentName } from "@still-void/ui/react";
import type { CategoryKey } from "@/lib/content/schema";
import type { TocItem } from "@/lib/content/text";

export type { CategoryKey };
export type { TocItem };

export interface Category {
  label: string;
  /**
   * Nome do acento no design system. Quem resolve para uma cor concreta é o
   * `resolveCategoryColor` da lib, dentro do `CategoryPill`.
   */
  color: AccentName;
}

/**
 * A lib só tem quatro acentos. `carreira` e `fde` reaproveitam amber e cyan —
 * o rótulo continua distinto.
 */
export const CATEGORIES: Record<CategoryKey, Category> = {
  ia: { label: "IA", color: "violet" },
  prompt: { label: "Prompt Eng.", color: "violet" },
  dev: { label: "Dev", color: "mint" },
  arch: { label: "Arquitetura", color: "amber" },
  ts: { label: "TypeScript", color: "cyan" },
  carreira: { label: "Carreira", color: "amber" },
  fde: { label: "FDE", color: "cyan" },
};

/** Shape the listing cards render. Dates are already formatted (`12 Mai 2026`). */
export interface Post {
  slug: string;
  category: CategoryKey;
  title: string;
  excerpt: string;
  date: string;
  readMin: number;
  author: string;
  tags: string[];
}
