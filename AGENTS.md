<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Project structure

Static personal blog. Posts are MDX files; merging a PR publishes them. There
is no database, CMS, auth, or curation pipeline. That system is archived at
the git tag `legacy-curation`.

For commands, coverage, and the git workflow, see `CLAUDE.md`. For how a post
is written, see `README.md`.

### Top-level layout

```text
content/posts/     YYYY-MM-DD-slug.mdx (the only published body)
content/social/    optional linkedin.md and x-thread.md, not rendered
content/sources.yml  external radar feeds, not read by the site
src/app/           App Router pages, sitemap, robots, RSS, OG images
src/components/    thin wrappers over @still-void/ui
src/lib/           content schema, loader, SEO, RSS, site config
scripts/           content validation and the link check
e2e/               Playwright
__tests__/         Vitest
```

### Content rules

- Frontmatter is `src/lib/content/schema.ts`. The filename date and slug must
  match. `status: draft` is omitted from production (`NODE_ENV=production`
  and `VERCEL_ENV` not `preview`/`development`).
- Do not set a post's body anywhere except the MDX file. Do not reintroduce a
  database to store posts.
- `src/lib/site.ts` is the only public URL. Do not read it from the environment.
- New visual styling for the public blog belongs in `@still-void/ui`, not in
  `globals.css`. Components that render a link use the library's recipes
  around `next/link` (`PostCard`, `FeaturedCard`, `Header`, `Footer`).
  `globals.css` only aliases `--sv-*` and defines the code-token palette
  (`--tok-*`).

### `src/lib` vs components

- `src/lib/content/` is the content core: schema, load, toc, rss, seo, render.
- `src/components/` is presentation. It consumes the `Post` card shape from
  `src/lib/posts.ts`.
