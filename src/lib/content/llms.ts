import type { PostDocument } from "./load";

export interface LlmsSite {
  readonly name: string;
  readonly description: string;
  readonly url: string;
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function linkLabel(title: string): string {
  return oneLine(title).replace(/[[\]]/g, "");
}

/**
 * `/llms.txt` v2.1. Only published posts: this file is the light index an
 * editor reads to see whether a pitch repeats a theme, so drafts stay out.
 * The notes after each link are the post excerpt (theme and angle).
 */
export function buildLlmsTxt(
  posts: readonly PostDocument[],
  site: LlmsSite,
): string {
  const origin = site.url.replace(/\/+$/, "");
  const published = posts
    .filter((post) => post.status === "published")
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const items = published.map((post) => {
    const tags = post.tags.join(", ");
    const notes = `${post.date}. Tags: ${tags}. ${oneLine(post.excerpt)}`;
    return `- [${linkLabel(post.title)}](/posts/${post.slug}): ${notes}`;
  });

  return [
    `# ${site.name}`,
    "",
    `> ${oneLine(site.description)}`,
    "",
    `Base URL: ${origin}/`,
    "",
    "## Posts",
    "",
    "Índice dos textos publicados. Cada item diz o tema e o ângulo, para saber se uma pauta repete um texto sem abrir o artigo.",
    "",
    ...items,
    "",
  ].join("\n");
}
