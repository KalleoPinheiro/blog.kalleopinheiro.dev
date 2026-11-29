# CLAUDE.md

Guidance for working in this repository.

## Before You Start

Read `AGENTS.md` for the layout. Next.js 16 has breaking changes — check
`node_modules/next/dist/docs/` before writing code.

## Architecture

Static MDX blog. Content flows from `content/posts/YYYY-MM-DD-slug.mdx`
through the Zod schema in `src/lib/content/schema.ts` into the App Router.
Publishing is merging the PR. Drafts are hidden in production.

There is no database and no required environment variable. The public URL is
`https://blog.kalleopinheiro.com.br` in `src/lib/site.ts`.

The previous curation pipeline, CMS, and Postgres app are on the git tag
`legacy-curation`. Do not resurrect them unless asked.

`content/sources.yml` and `content/social/` are not rendered.

## Core Engineering Principles

- **YAGNI:** implement only what was asked.
- **DRY:** reuse the content loader and the site config. Don't parse MDX in a second place.
- **SOLID:** schema, load, render, and pages stay separate.
- **Simplicity:** early returns, small functions.
- **Strict typing:** no `any`. Prefer immutable data.
- **Side effects:** reading the content directory is the only I/O on the request path, and it happens at build time.

## Test-Driven Development (TDD)

- **TDD is mandatory:** tests before behavior (Red → Green → Refactor).
- **AAA:** Arrange, Act, Assert.
- **BDD names:** `describe('Dado [context]', () => { it('Deve [behavior] quando [condition]', ...) })`.
- **Isolate units:** schema and RSS tests don't need the dev server. The real
  `rsc-mental-model` post is asserted from disk so the migration can't rot.

## Git Workflow & Conventions

- **GitHub Flow.** Don't commit straight to `main`.
- **Branch:** `feature/<slug>` from latest `main` (`git fetch origin main` first).
- **Before push:** `git fetch origin main && git rebase origin/main`, re-run tests, then push (`--force-with-lease` after a rebase).
- **Commits:** `feat:`, `fix:`, `chore:`, `test:`, `refactor:`, `docs:`.

## Execution Protocol

1. Branch from latest `main`.
2. Write the test skeleton (TDD, BDD, AAA).
3. Implement the minimum that passes.
4. Refactor for the principles above.
5. `pnpm lint`, `pnpm content:validate`, `pnpm test:coverage`.
6. Rebase on `main`, re-verify, push.

## Build, Lint, Format

**Package manager:** pnpm (exclusive).

```bash
pnpm install
pnpm dev
pnpm build          # validates content, then next build
pnpm start
pnpm lint           # Biome
pnpm format
pnpm lint:md
pnpm format:md
pnpm typecheck
pnpm content:validate
pnpm test
pnpm test:coverage  # 85% lines/functions/statements, 75% branches
pnpm test:e2e
pnpm check:links    # needs pnpm start
```

Biome uses 2-space indentation. Markdown fences must declare a language
(markdownlint MD040). Tooling docs under `.specify/` and `.claude/` are ignored.

No `DATABASE_URL`. Tests do not need Postgres.

## Project Setup Notes

- **TypeScript:** strict. Alias `@/*` → `src/*`.
- **React:** 19. React Compiler is on — don't add manual memoization.
- **Design system:** `@still-void/ui`. New public-blog styling goes upstream.
- **CI:** lint, markdown, content validation, coverage, build, typecheck, link check. See `.github/workflows/ci.yml`.
