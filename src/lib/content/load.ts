import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import type { Post } from "@/lib/posts";
import { site } from "@/lib/site";
import {
  ContentValidationError,
  formatZodError,
  type PostFrontmatter,
  postFrontmatterSchema,
} from "./schema";
import { extractToc, formatPostDate, readingMinutes } from "./text";
import { type ContentEnv, includeDrafts } from "./visibility";

const FILENAME = /^(\d{4}-\d{2}-\d{2})-(.+)\.mdx$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function splitFrontmatter(
  filename: string,
  raw: string,
): { data: unknown; content: string } {
  const match = FRONTMATTER.exec(raw);
  if (!match?.[1]) {
    throw new ContentValidationError(`${filename}: missing frontmatter`);
  }
  let data: unknown;
  try {
    data = parseYaml(match[1]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ContentValidationError(`${filename}: ${message}`);
  }
  return { data, content: match[2] ?? "" };
}

export interface PostDocument extends PostFrontmatter {
  readonly body: string;
  readonly toc: ReturnType<typeof extractToc>;
  readonly readMin: number;
  readonly dateLabel: string;
  readonly updatedLabel?: string;
  readonly file: string;
}

export function postsDirectory(): string {
  return path.join(process.cwd(), "content", "posts");
}

export function parsePostFile(filename: string, raw: string): PostDocument {
  const match = FILENAME.exec(filename);
  if (!match) {
    throw new ContentValidationError(
      `${filename}: expected content/posts/YYYY-MM-DD-slug.mdx`,
    );
  }
  const fileDate = match[1];
  const fileSlug = match[2];
  if (!fileDate || !fileSlug) {
    throw new ContentValidationError(
      `${filename}: expected content/posts/YYYY-MM-DD-slug.mdx`,
    );
  }

  const parsed = splitFrontmatter(filename, raw);
  const frontmatter = postFrontmatterSchema.safeParse(parsed.data);
  if (!frontmatter.success) {
    throw new ContentValidationError(
      formatZodError(filename, frontmatter.error),
    );
  }

  const data = frontmatter.data;
  if (data.date !== fileDate) {
    throw new ContentValidationError(
      `${filename}: date ${data.date} does not match the filename date ${fileDate}`,
    );
  }
  if (data.slug !== fileSlug) {
    throw new ContentValidationError(
      `${filename}: slug "${data.slug}" does not match the filename slug "${fileSlug}"`,
    );
  }

  const body = parsed.content.trim();
  if (body.length === 0) {
    throw new ContentValidationError(`${filename}: body is empty`);
  }

  return {
    ...data,
    body,
    toc: extractToc(body),
    readMin: readingMinutes(body),
    dateLabel: formatPostDate(data.date),
    updatedLabel: data.updated ? formatPostDate(data.updated) : undefined,
    file: filename,
  };
}

function byNewest(a: PostDocument, b: PostDocument): number {
  return b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
}

/** Reads and validates every MDX post. Drafts are included; callers filter. */
export function loadPostsFrom(directory: string): PostDocument[] {
  let names: string[];
  try {
    names = readdirSync(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ContentValidationError(
      `Cannot read posts directory ${directory}: ${message}`,
    );
  }

  const errors: string[] = [];
  const posts: PostDocument[] = [];

  for (const filename of names.filter((name) => !name.startsWith("."))) {
    if (!filename.endsWith(".mdx")) {
      errors.push(`${filename}: only .mdx posts are allowed in content/posts`);
      continue;
    }
    try {
      const raw = readFileSync(path.join(directory, filename), "utf8");
      posts.push(parsePostFile(filename, raw));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  const seen = new Set<string>();
  for (const post of posts) {
    if (seen.has(post.slug)) {
      errors.push(`${post.file}: duplicate slug "${post.slug}"`);
    }
    seen.add(post.slug);
  }

  if (errors.length > 0) {
    throw new ContentValidationError(errors.join("\n"));
  }

  return posts.sort(byNewest);
}

let cache: PostDocument[] | undefined;

export function getAllPosts(): PostDocument[] {
  if (process.env.NODE_ENV === "development") {
    return loadPostsFrom(postsDirectory());
  }
  cache ??= loadPostsFrom(postsDirectory());
  return cache;
}

export function selectVisiblePosts(
  posts: readonly PostDocument[],
  env: ContentEnv = process.env,
): PostDocument[] {
  const visible = includeDrafts(env)
    ? posts
    : posts.filter((post) => post.status === "published");
  return [...visible].sort(byNewest);
}

export function getVisiblePosts(env: ContentEnv = process.env): PostDocument[] {
  return selectVisiblePosts(getAllPosts(), env);
}

export function getPost(
  slug: string,
  env: ContentEnv = process.env,
): PostDocument | undefined {
  return getVisiblePosts(env).find((post) => post.slug === slug);
}

export function toCardPost(post: PostDocument): Post {
  return {
    slug: post.slug,
    category: post.category,
    title: post.title,
    excerpt: post.excerpt,
    date: post.dateLabel,
    readMin: post.readMin,
    author: site.author,
    tags: [...post.tags],
  };
}

export function splitFeatured<T>(posts: readonly T[]): {
  featured: T | undefined;
  rest: T[];
} {
  const [featured, ...rest] = posts;
  return { featured, rest };
}

const CATEGORY_SCORE = 1;
const TAG_SCORE = 1;

export function relatedPosts(
  posts: readonly PostDocument[],
  slug: string,
  limit = 2,
): PostDocument[] {
  const current = posts.find((post) => post.slug === slug);
  if (!current) return [];
  const currentTags = new Set(current.tags);
  return posts
    .filter((post) => post.slug !== slug)
    .map((post) => {
      const shared = new Set(post.tags.filter((tag) => currentTags.has(tag)))
        .size;
      const score =
        (post.category === current.category ? CATEGORY_SCORE : 0) +
        shared * TAG_SCORE;
      return { post, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      if (a.post.date !== b.post.date) {
        return a.post.date < b.post.date ? 1 : -1;
      }
      return a.post.slug < b.post.slug ? -1 : 1;
    })
    .slice(0, limit)
    .map((item) => item.post);
}
