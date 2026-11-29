export interface TocItem {
  id: string;
  label: string;
}

const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

const WORDS_PER_MINUTE = 200;

/** `2026-05-12` → `12 Mai 2026`. The day keeps its filename padding (`02`). */
export function formatPostDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  const monthIndex = Number(month) - 1;
  const label = MONTHS[monthIndex];
  if (!year || !day || !label) {
    throw new Error(`Cannot format date ${iso}`);
  }
  return `${day} ${label} ${year}`;
}

export function slugifyHeading(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, "").trim();
}

/**
 * Headings in document order. Explicit `<H2 id="...">` wins so migrated posts
 * keep their anchors; markdown `##` headings get a slug from the label.
 */
export function extractToc(body: string): TocItem[] {
  const items: TocItem[] = [];
  let inFence = false;
  let inCodeBlock = false;

  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    if (!inCodeBlock && trimmed.startsWith("<CodeBlock")) {
      inCodeBlock = true;
    }
    if (inCodeBlock) {
      if (trimmed.includes("</CodeBlock>")) inCodeBlock = false;
      continue;
    }

    const component = trimmed.match(/^<H2\s+id="([^"]+)"[^>]*>(.*?)<\/H2>$/);
    if (component?.[1] && component[2] !== undefined) {
      items.push({ id: component[1], label: stripTags(component[2]) });
      continue;
    }

    const markdown = trimmed.match(/^##\s+(.+?)\s*$/);
    if (markdown?.[1]) {
      const label = stripTags(markdown[1].replace(/\s+\{#.*\}\s*$/, ""));
      if (label.length > 0) {
        items.push({ id: slugifyHeading(label), label });
      }
    }
  }

  return items;
}

/** Rough reading time. Code fences and embedded code samples are not prose. */
export function readingMinutes(body: string): number {
  const prose = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\{`[\s\S]*?`\}/g, " ")
    .replace(/<[^>]+>/g, " ");
  const words = prose.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return Math.max(1, Math.round(words.length / WORDS_PER_MINUTE));
}
