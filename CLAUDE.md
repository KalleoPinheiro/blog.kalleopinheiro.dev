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

**Persistence is dual-adapter behind async ports** (every repository has an
in-memory and a Postgres/Drizzle adapter, chosen by `resolveDbMode()`). Depend on
the port, never a concrete adapter — this is what lets unit tests run with no DB.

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
pnpm test                    # Vitest unit run (in-memory adapters; no DB needed)
pnpm test:watch              # Vitest watch mode
pnpm test:coverage           # Unit run with coverage (80% enforced)
pnpm exec vitest run path/to/file.test.ts   # Run a single test file
pnpm exec vitest run -t "Deve ..."           # Run tests matching a name
pnpm test:e2e                # Cypress E2E (expects a server on :3000)
pnpm test:ci                 # Full gate: build + dev server + coverage + E2E

pnpm db:up / db:down         # Local Postgres via docker compose
pnpm db:generate             # Drizzle: generate a migration from schema changes
pnpm db:migrate              # Apply migrations
pnpm db:seed                 # Seed the admin + sample data
pnpm db:reset                # DESTRUCTIVE: drop volume, re-migrate, re-seed

pnpm routine:ingest          # Run the ingest cron script (also :ideate, :enrich)
pnpm routine:ideate:smoke    # Smoke-test the Agent SDK ideate backend (loads .env.local)
```

**Ideate LLM backend.** `routine:ideate` calls Claude through one of two
backends, chosen by `ROUTINE_LLM_BACKEND`: unset → the raw Messages API
(`@anthropic-ai/sdk`, needs `ANTHROPIC_API_KEY`); `agent-sdk` → the Claude Agent
SDK, which can authenticate with a Pro/Max subscription token
(`CLAUDE_CODE_OAUTH_TOKEN`, from `claude setup-token`) instead of an API key. See
`.env.example` for the variables. `routine:enrich` honours the same
`ROUTINE_LLM_BACKEND` switch. The routine scripts read `process.env` directly and
do NOT auto-load `.env` files — export the vars in your shell, or run with Node's
`--env-file=.env.local` (as `routine:ideate:smoke` does).

Unit tests run on the in-memory adapters with no Postgres: when `DATABASE_URL` is
unset, `resolveDbMode()` selects in-memory in test mode — `NODE_ENV=test` (which
Vitest sets) or `USE_IN_MEMORY=true`. CI runs `pnpm lint`, `pnpm lint:md`,
coverage, and E2E.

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
- **Testing:** Vitest + React Testing Library for unit tests (80% coverage enforced), Cypress for E2E tests. See `__tests__/TESTING.md` for guides. Commands: `pnpm test` (unit), `pnpm test:watch`, `pnpm test:coverage`, `pnpm test:e2e`, `pnpm test:ci`.
- **Tailwind CSS:** v4 with @tailwindcss/postcss (PostCSS v4). See `tailwind.config.ts` for customization.
- **CI/CD:** Configured with GitHub Actions (pnpm caching, linting, tests). See `.github/workflows/ci.yml`.
