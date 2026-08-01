import { CategoryPill as StillVoidCategoryPill } from "@still-void/ui/react";
import { CATEGORIES, type CategoryKey } from "@/lib/posts";

interface CategoryPillProps {
  category: CategoryKey;
}

/**
 * Traduz a chave de categoria do domínio para o pill do design system. A lib
 * cuida do ponto colorido, da resolução da cor e da semântica de teclado
 * quando o pill é interativo.
 */
export function CategoryPill({ category }: CategoryPillProps) {
  const c = CATEGORIES[category];
  if (!c) return null;
  return <StillVoidCategoryPill label={c.label} color={c.color} />;
}
