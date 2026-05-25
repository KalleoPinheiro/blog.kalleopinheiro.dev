import { CATEGORIES, type CategoryKey } from "@/lib/posts";

interface CategoryPillProps {
  category: CategoryKey;
}

export function CategoryPill({ category }: CategoryPillProps) {
  const c = CATEGORIES[category];
  if (!c) return null;
  return (
    <span className="pill">
      <span className="dot" style={{ background: c.color }} />
      {c.label}
    </span>
  );
}
