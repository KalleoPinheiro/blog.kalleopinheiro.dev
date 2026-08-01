# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Before You Start

Read `@AGENTS.md` for context on technologies used and project structure. Next.js 16 has breaking changes from older versions — check `node_modules/next/dist/docs/` before writing code.

## Architecture (the big picture)

This is a personal blog whose distinguishing feature is an **AI content-curation
pipeline** (`specs/006-curation-pipeline/`). Understanding the pipeline is the
key to working anywhere in `src/modules/curation` or `routines/`.

**The pipeline is a state machine.** Content flows
`RawItem → Proposal → Draft → Post`, and every status-changing write goes through
`nextState()` in `src/modules/curation/domain/transitions.ts` — the single source
of truth (`TRANSITIONS` table, spec §2.4). Statuses and event types are *derived*
from that table, so illegal jumps (e.g. `published → pending`) are rejected — at
compile time for statically-typed call sites, and at runtime via
`IllegalTransitionError` (mapped to 409) for values read from the database. Never
set a status with a raw setter; compute the target through the table.

**Transitions are compare-and-set (CAS), and "conflict" is a first-class
outcome.** Repository writes match on the expected current state; a miss returns
`{ ok: false, reason: "conflict" }` rather than throwing, which controllers map to
HTTP 409. This is how the pipeline stays correct under concurrent actors (the UI
and the routines both act on the same entities). Multi-step writes (e.g. consume a
RawItem *and* create a Proposal) run inside one transaction so a conflict commits
nothing. See `curation.controller.ts` for the result-type discipline.

**Routines are separate cron scripts, not part of the Next.js build.** `ingest`
(discover items), `ideate` (LLM → proposals), and `enrich` (LLM → drafts) are
standalone `tsx` entrypoints under `routines/` that POST to Bearer-guarded
`/api/routines/*` endpoints. Logic lives in unit-tested `routines/lib/`. See
AGENTS.md for why they live at the top level.

**Persistence is PostgreSQL-only behind async ports.** Every repository is a
Postgres/Drizzle adapter over the shared client; `DATABASE_URL` is required in
every environment, including tests (which run against a real Postgres). Depend
on the port, never the concrete adapter, and run multi-step writes through the
`with*Transaction` helpers. There is no in-memory adapter.

**Side effects are best-effort and never-throw (spec G6).** Notifications
(`src/modules/notifications`: Web Push with a Telegram fallback) and publish-time
cross-posts fire post-commit and map every failure to an outcome value, so a
delivery failure can never revert the action that triggered it.

## Core Engineering Principles

- **YAGNI (You Aren't Gonna Need It):** Implement only what's explicitly requested. Don't anticipate features or abstractions.
- **DRY (Don't Repeat Yourself):** Reuse existing logic. Extract repeated patterns into shared utilities.
- **SOLID principles:**
  - **Single Responsibility Principle:** Each module, component, or function has one reason to change.
  - **Dependency Inversion:** Inject dependencies; don't hard-code them. Prefer abstractions over concrete implementations.
- **Composition over Inheritance:** Build modular, composable components. Avoid deep inheritance chains.
- **Simplicity:** Keep cyclomatic complexity low. Use early returns instead of deep nesting. Break complex functions into smaller, testable units.
- **Strict Typing & Immutability:** Never use `any`. All data contracts must be explicit and type-safe. Prefer immutable patterns; avoid mutating state directly.
- **Isolate Side Effects:** Separate UI/Presentation from business logic and data access (APIs). Use pure functions whenever possible.

## Test-Driven Development (TDD)

- **TDD is mandatory:** Write tests BEFORE implementation (Red → Green → Refactor).
- **AAA Pattern:** Structure all tests as Arrange (setup) → Act (execute) → Assert (verify).
- **BDD Nomenclature:** Use behavior-driven language in test names: `describe('Dado [context]', () => { it('Deve [expected behavior] quando [condition]', ...) })`.
- **Mock External Dependencies:** Rigorously isolate units under test. Use factories or seeding for clean test data.

## Git Workflow & Conventions

- **Model:** GitHub Flow. Never commit directly to `main`.
- **New task = new branch:** At the start of **every** new task, create a branch using the
  **`feature/***`** prefix, branched from the **latest `main`** (always `git fetch origin main`
  first). The `***` is a **direct, succinct slug** describing what the branch sets out to do
  (kebab-case). Example: `feature/post-comments`.
- **Before every push:** Update `main` and rebase the working `feature/*` branch on top of it
  before pushing: `git fetch origin main && git rebase origin/main` (resolve conflicts, re-run
  tests), then `git push` (use `--force-with-lease` after a rebase).
- **Branch Naming:** `tipo/descricao-kebab-case` (e.g., `feature/user-authentication`, `fix/login-redirect`, `test/auth-flow`).
- **Commits:** Use Semantic Commits: `feat:`, `fix:`, `chore:`, `test:`, `refactor:`, `docs:` followed by a brief description.

## Execution Protocol

When starting a task:

1. Create a new `feature/***` branch from the latest `main` (`git fetch origin main` first).
2. Write test skeleton following TDD, BDD, and AAA.
3. Implement minimal code to pass tests (respecting YAGNI and DRY).
4. Refactor to ensure SRP, DIP, strict typing, side-effect isolation, and low complexity.
5. Verify tests pass and code meets quality standards.
6. Present the final, formatted code.
7. Before pushing, rebase the branch on the latest `main` (`git fetch origin main && git rebase origin/main`), re-verify, then push.

## Build, Lint, Format

**Package Manager**: pnpm v8+ (exclusive; do not use npm or yarn)

```bash
pnpm install    # Install dependencies
pnpm dev        # Start dev server (localhost:3000)
pnpm build      # Production build
pnpm start      # Start production server
pnpm lint       # Biome lint check (TS/JS)
pnpm format     # Biome auto-format (TS/JS)
pnpm lint:md    # markdownlint check (all docs)
pnpm format:md  # markdownlint auto-fix (all docs)
```

Biome (v2.2.0) handles linting and formatting for TS/JS with 2-space indentation. No manual ESLint/Prettier config needed.

**Tests, database, and routines**:

```bash
pnpm test                    # Vitest (requires DATABASE_URL — real Postgres)
pnpm test:watch              # Vitest watch mode
pnpm test:coverage           # Coverage run (90% thresholds enforced)
pnpm exec vitest run path/to/file.test.ts   # Run a single test file
pnpm exec vitest run -t "Deve ..."           # Run tests matching a name
pnpm test:e2e                # Playwright E2E (starts the dev server itself)
pnpm test:ci                 # Full gate: build + coverage + seed + E2E

pnpm db:up / db:down         # Local Postgres via docker compose
pnpm db:generate             # Drizzle: generate a migration from schema changes
pnpm db:migrate              # Apply migrations
pnpm db:seed                 # Seed the admin + sample data
pnpm db:reset                # DESTRUCTIVE: drop volume, re-migrate, re-seed

pnpm routine:ingest          # Run the ingest cron script (also :ideate, :enrich)
pnpm routine:ideate:smoke    # Smoke-test the Agent SDK ideate backend (loads .env.local)
```

**Ideate/Enrich LLM backend.** Both routines call Claude through the Claude
Agent SDK (`@anthropic-ai/claude-agent-sdk`), which authenticates from the
ambient env: set `CLAUDE_CODE_OAUTH_TOKEN` to run on a Pro/Max subscription
(from `claude setup-token`, no pay-per-use credits) or `ANTHROPIC_API_KEY` for
API credits. See `.env.example` for the variables. The routine scripts read
`process.env` directly and do NOT auto-load `.env` files — export the vars in
your shell, or run with Node's `--env-file=.env.local` (as
`routine:ideate:smoke` does).

Tests run against a **real Postgres** (`pnpm db:up && pnpm db:migrate`, then
export `DATABASE_URL`, e.g. `postgresql://blog:blog@localhost:5432/blog`).
Vitest's globalSetup applies migrations; DB-touching tests call
`truncateAllTables()` (`__tests__/setup/test-db.ts`) in `beforeEach`; test
files run serially because the database is shared. There is no in-memory
mode. CI runs `pnpm lint`, `pnpm lint:md`, coverage, and Playwright E2E
against a Postgres service container.

**Markdown**: markdownlint-cli2 standardizes all `.md` files via the root
`.markdownlint-cli2.jsonc` (e.g. fenced blocks must declare a language — MD040).
Tooling-managed docs (`.specify/`, `.claude/`) are ignored. Run `pnpm lint:md`
locally; CI enforces it as a dedicated step alongside `pnpm lint`.

**pnpm Usage**:

- Use `pnpm add package@version` to add dependencies (not `npm install`)
- Use `pnpm remove package` to remove dependencies
- Commit `pnpm-lock.yaml` after any dependency changes
- See `/specs/003-configure-pnpm/quickstart.md` for detailed workflow

## Why pnpm?

**Decision**: Adopted pnpm v8+ as exclusive package manager (2026-05-26)

**Rationale**:

- **Performance**: 40-50% faster installs than npm
- **Disk Space**: ~60% smaller node_modules footprint (strict symlink-based storage)
- **Deterministic Installs**: Frozen lockfile ensures reproducible builds across machines/CI
- **Strict Dependencies**: Peer dependency validation prevents silent incompatibilities
- **Modern Tooling**: Better integration with monorepo tools and modern build systems

**Trade-offs**:

- Team members need pnpm installed globally (one-time setup)
- Slightly different CLI from npm (though very similar for common tasks)

**Migration Notes**:

- Migrated from npm via `pnpm import` (preserved exact versions from package-lock.json)
- Removed npm/yarn lockfiles to prevent conflicts
- All npm scripts work identically via pnpm

## Project Setup Notes

- **TypeScript:** Strict mode enabled. Path alias: `@/*` → `src/*`.
- **React:** Version 19.2.4. Use latest hook patterns.
- **React Compiler:** v1.0.0 enabled (`babel-plugin-react-compiler`) — automatic memoization; no explicit optimizations needed.
- **Testing:** Vitest + React Testing Library against real Postgres (90% coverage enforced), Playwright for E2E tests under `e2e/`. See `__tests__/TESTING.md` for guides. Commands: `pnpm test`, `pnpm test:watch`, `pnpm test:coverage`, `pnpm test:e2e`, `pnpm test:ci` (all DB commands need `DATABASE_URL`).
- **Tailwind CSS:** v4 with @tailwindcss/postcss (PostCSS v4). See `tailwind.config.ts` for customization.
- **Design system:** `@still-void/ui` — extracted from this prototype, consumed from npm. New styling for the public blog goes upstream to that library, not into `src/components/` (thin wrappers) or `globals.css` (alias layer only). See AGENTS.md and `specs/009-still-void-ui-migration/spec.md`.
- **CI/CD:** Configured with GitHub Actions (pnpm caching, linting, tests). See `.github/workflows/ci.yml`.
