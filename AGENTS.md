<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Project structure

Where things live and why (Phase H — keep this in lockstep with the code; see
the "Definition of Done" in `CONTRIBUTING.md`). For engineering principles,
commands, and the git workflow, see `CLAUDE.md`.

### Top-level layout

```text
src/                 Next.js app + domain modules (see below)
routines/            Standalone scheduled scripts (ingest/ideate/enrich)
__tests__/           Vitest unit tests, mirroring src/ and routines/
e2e/                 Playwright E2E tests (specs + shared helpers)
specs/               Feature specs, plans, and the curation roadmap
scripts/             One-off operational scripts (e.g. db-seed)
public/              Static assets
```

`routines/` lives at the top level **by design**, not by drift: each routine is
a standalone `tsx` script run on a cron (`pnpm tsx routines/<name>.ts`) that POSTs
to the Bearer endpoints — it is not part of the Next.js build. This is the
decision recorded in `specs/006-curation-pipeline/plan.md` (Phase 6 layout +
the 2026-06-07 "routines = scheduled Node scripts" entry). Logic lives in the
unit-tested `routines/lib/`; the entrypoints are thin runtime wiring.

**LLM backend (Ideate + Enrich).** Both LLM routines call Claude through the
Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`), which authenticates from
the ambient env and so can run on a Pro/Max subscription token
(`CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`) or an `ANTHROPIC_API_KEY`.
The shared SDK plumbing lives in `routines/lib/agent-sdk-client.ts`
(`runStructuredQuery` + the message-stream collector); the two thin backends
(`agent-sdk-generator.ts` for proposals, `agent-sdk-draft-generator.ts` for
drafts) add only their schema and prompt, producing a Zod-validated value via
JSON-schema structured output. Eyeball the Agent SDK output without a server via
`pnpm routine:ideate:smoke` (the routine scripts read `process.env` directly, so
it loads `.env.local` with Node's `--env-file`).

### Inside `src/`

```text
src/app/             Next.js routes (App Router): pages + /api route handlers
src/components/       Shared React components
src/content/          MDX/markdown content
src/lib/              Thin app/UI-facing adapters over the domain modules
src/modules/          Feature modules (the domain core; DDD-style)
```

**The design system is a dependency, not code in this repo.** Still Void was
extracted out of this prototype and is consumed from npm as
[`@still-void/ui`](https://github.com/KalleoPinheiro/still-void). Anything about
how the public blog *looks* — tokens, component styles, spacing, motion —
belongs in that library; `src/components/` holds only thin wrappers over it.
**New styling goes upstream, not here.** Two consequences worth knowing before
touching the UI:

- Components that render a link (`PostCard`, `FeaturedCard`, `Header`,
  `Footer`) use the library's *recipes* (`postCard()`, `headerClasses`, …)
  around `next/link` instead of the library's React components, which emit a
  plain `<a href>` and would drop prefetch and client-side navigation.
  Everything without a link — `Hero`, `Sidebar`, `Prose`, `Callout`, plus the
  client pieces (`ThemeProvider`, `ThemeToggle`, `TableOfContents`,
  `ReadingProgress`, `CopyButton`) — comes straight from `@still-void/ui/react`
  and `/react/client`. `CodeBlock` is the one exception: it's a local wrapper
  (`src/components/CodeBlock.tsx`) that feeds the library's `CodeBlock` with
  pre-tokenized markup via `rendered` — the library dropped syntax
  highlighting on purpose and expects the consumer to bring it (see
  `src/components/code-highlight.ts`).
- The library namespaces everything (`--sv-*`, `.sv-*`), so `src/app/globals.css`
  keeps only a thin alias layer (`--text: var(--sv-text)`, …) for the admin and
  the CMS, which the design system does not cover. Those aliases derive from
  `--sv-*` — never re-declare a literal color for a token the library already
  defines. The one exception is the code-highlighter palette (`--tok-*`): the
  library has no code-token concept, so those five colors stay literal until
  (if ever) that palette moves upstream too.

See `specs/009-still-void-ui-migration/spec.md`.

**`src/lib` vs `src/modules`** — the boundary, so new code has one obvious home:

- `src/modules/<feature>/` holds the **domain core**: business logic, data
  contracts, and persistence. New behavior, types, and rules go here.
- `src/lib/` holds **thin adapters** that re-shape a module's domain types for
  the UI (e.g. `src/lib/posts.ts` re-exports the posts domain as the editable
  content shape the components consume). Keep it small; no business logic.

### Module convention (`src/modules/<feature>/`)

```text
domain/     Types, zod schemas, state machines (pure, no I/O)
data/        Repositories — async ports with the Postgres/Drizzle adapter
services/    Business logic and side-effect wrappers (push, etc.)
api/         Controllers / route-handler helpers (Bearer, idempotency)
actions/     Next.js server actions
```

`src/modules/cms/` is the **config-driven headless CMS** (Payload model, no
GraphQL): collections/globals declared in `cms.config.ts`, generic JSONB
persistence, REST API under `/api/cms` (catch-all route), and the admin UI at
`/admin/cms` — all derived from that one config. See `docs/cms.md`.

`src/modules/shared/` holds cross-cutting infrastructure rather than a feature:
`database/` (Drizzle client + schema + migrations + Postgres seed), `http/`,
`idempotency/`, and `logging/` (the server-side `pino` instance).

Persistence is **PostgreSQL-only behind async ports**: every repository is a
Postgres/Drizzle adapter over the shared client, and `DATABASE_URL` is required
in every environment — including tests, which run against a real Postgres
(Vitest's globalSetup migrates it; `__tests__/setup/test-db.ts` truncates
between tests). There is no in-memory adapter. Controllers, pages, and routes
depend only on the port, never on a concrete adapter, and multi-step writes go
through the `with*Transaction` helpers so they commit or roll back together.
See `docs/ARCHITECTURE.md` for the full picture.
