import { ApiReference } from "@scalar/nextjs-api-reference";

/** Scalar interactive API reference, rendering the spec served at /api/docs. */
export const GET = ApiReference({
  url: "/api/docs",
  pageTitle: "Posts Headless CMS — API Reference",
});
