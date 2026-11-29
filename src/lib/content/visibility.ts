export interface ContentEnv {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
}

/**
 * Drafts stay out of production. Local dev and Vercel preview builds include
 * them so a content PR can be read before it is merged.
 */
export function includeDrafts(env: ContentEnv = process.env): boolean {
  if (env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development") {
    return true;
  }
  return env.NODE_ENV !== "production";
}
