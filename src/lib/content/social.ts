import { readdirSync, statSync } from "node:fs";
import path from "node:path";

/** Companions an author may commit next to a post. They are not rendered. */
export const SOCIAL_FILES = ["linkedin.md", "x-thread.md"] as const;

export function socialDirectory(): string {
  return path.join(process.cwd(), "content", "social");
}

/**
 * `content/social/<slug>/linkedin.md` and `x-thread.md` are writing aids.
 * A directory that doesn't match a post, or a stray file, fails CI.
 * `requiredSlugs` (published posts) must have both files.
 */
export function validateSocialCompanions(
  socialDir: string,
  slugs: ReadonlySet<string>,
  requiredSlugs: ReadonlySet<string> = new Set(),
): string[] {
  let entries: string[];
  try {
    entries = readdirSync(socialDir);
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (code === "ENOENT") return [];
    const message = error instanceof Error ? error.message : String(error);
    return [`Cannot read ${socialDir}: ${message}`];
  }

  const errors: string[] = [];
  for (const name of entries) {
    if (name === "README.md" || name.startsWith(".")) continue;
    const full = path.join(socialDir, name);
    if (!statSync(full).isDirectory()) {
      errors.push(
        `content/social/${name}: expected a directory named after a post slug`,
      );
      continue;
    }
    if (!slugs.has(name)) {
      errors.push(`content/social/${name}: no post with slug "${name}"`);
    }
    for (const file of readdirSync(full)) {
      if (file.startsWith(".")) continue;
      if (!SOCIAL_FILES.includes(file as (typeof SOCIAL_FILES)[number])) {
        errors.push(
          `content/social/${name}/${file}: expected linkedin.md or x-thread.md`,
        );
      }
    }
  }

  for (const slug of requiredSlugs) {
    for (const file of SOCIAL_FILES) {
      const full = path.join(socialDir, slug, file);
      try {
        if (!statSync(full).isFile()) {
          errors.push(
            `content/social/${slug}/${file}: required for a published post`,
          );
        }
      } catch {
        errors.push(
          `content/social/${slug}/${file}: required for a published post`,
        );
      }
    }
  }
  return errors;
}
