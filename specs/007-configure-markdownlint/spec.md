# Feature Specification: Standardize Markdown with markdownlint

**Feature Branch**: `feature/configure-markdownlint`
**Created**: 2026-06-04
**Status**: Implemented
**Input**: "registrar que devemos padronizar os arquivos markdown do projeto com
markdownlint; precisamos configurá-lo no projeto"

## Why (context)

The project has **no markdown linter configured**. Biome (v2.2.0) lints and
formats TS/JS but does **not** cover Markdown. As a result `.md` files drifted
out of a shared standard:

- During the PR #58 review, multiple **MD040** findings appeared (fenced code
  blocks without a language identifier).
- Existing specs (`specs/003-*` … `specs/006-*`) mix tagged and untagged code
  fences, inconsistent heading spacing, and varying list styles.
- There is no automated gate, so every inconsistency must be caught by hand in
  review — slow and unreliable.

Standardizing with **markdownlint** gives a single, enforceable style for all
documentation (specs, READMEs, runbooks, `CLAUDE.md`/`AGENTS.md`).

## Goal

Adopt and configure markdownlint so that **all Markdown in the repository is
linted automatically**, locally and in CI, with a documented rule set and a
one-command autofix.

## Scope

1. **Tooling**: add `markdownlint-cli2` as a `devDependency` via pnpm.
2. **Config**: a repo-root `.markdownlint-cli2.jsonc` (or `.markdownlint.jsonc`)
   defining the rule set and any conscious relaxations.
3. **Ignore**: `node_modules`, build output (`.next`), and generated files.
4. **Scripts** (in `package.json`):
   - `lint:md` — check all `**/*.md`.
   - `format:md` — `markdownlint-cli2 --fix` autofix.
5. **CI**: add a markdown-lint step to `.github/workflows/ci.yml` (pnpm-cached),
   failing the build on violations.
6. **Backfill**: fix existing violations across the repo in the same PR (or a
   follow-up) so the tree is green when the gate turns on.
7. **Docs**: note the new `lint:md`/`format:md` workflow in `CLAUDE.md` (Build,
   Lint, Format section) and `AGENTS.md`.

## Decisions to make during implementation

- **`markdownlint-cli2` vs `markdownlint-cli`** — recommend `markdownlint-cli2`
  (faster, `.jsonc` config, glob-native, actively maintained).
- **Rule relaxations** — decide consciously, e.g.:
  - `MD013` (line length): likely **disable** or set a generous limit; prose and
    tables in these specs exceed 80 cols intentionally.
  - `MD033` (inline HTML): decide if any docs need raw HTML.
  - `MD024` (duplicate headings): may need `siblings_only` given repeated
    "Goal"/"Scope" headings across phases.
  - `MD041` (first line H1): keep enabled.
  - `MD040` (fenced code language): **keep enabled** — this is the rule that
    surfaced the original drift.
- **Integration point** — keep markdownlint separate from Biome (different file
  types); run both under an umbrella `lint` script if convenient.

## Acceptance Criteria

- [x] `markdownlint-cli2` added as a pnpm devDependency; `pnpm-lock.yaml` updated.
- [x] Root config file present with the agreed rule set and ignores
      (`.markdownlint-cli2.jsonc`).
- [x] `pnpm lint:md` and `pnpm format:md` scripts work.
- [x] CI runs markdown lint and fails on violations (dedicated step in
      `.github/workflows/ci.yml`).
- [x] All linted `.md` files pass (38 files, 0 errors).
- [x] `CLAUDE.md` documents the workflow. `AGENTS.md` is **not** updated: it is a
      tooling-managed Next.js rules block with no build/lint section, so the
      Build/Lint/Format docs live in `CLAUDE.md` only.

## Implementation notes (as shipped)

- **Relaxations**: `MD013` (line length) off; `MD024` `siblings_only`; `MD033`
  (inline HTML) off; `MD060` (table pipe spacing) off — no autofix in the pinned
  version and purely cosmetic; would churn every table. `MD040`/`MD041` kept on.
- **Ignored trees**: `node_modules`, `.next`, `.specify`, `.claude` (third-party
  / generated docs we do not own).
- **Backfill**: autofix resolved blank-line/spacing/strong-style rules; 34
  fenced blocks got an explicit `text` language tag; one bold pseudo-heading
  became a real heading; `README.md` gained a top-level `# H1`.
- **Pinned version**: `markdownlint-cli2` 0.22.1 (markdownlint 0.40.0).

## Out of scope

- Prose style/grammar checking (e.g. Vale) — separate concern.
- Rewriting documentation content; this is formatting/standardization only.
