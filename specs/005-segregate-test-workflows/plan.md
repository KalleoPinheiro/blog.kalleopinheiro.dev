# Implementation Plan: CI/CD Test Strategy Segregation

**Branch**: `005-segregate-test-workflows` | **Date**: 2026-05-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-segregate-test-workflows/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Segregate CI/CD test execution into separate, independent workflows: unit tests (fast, no server), E2E tests (headless server + Cypress), and a local combined script for developers. This reduces feedback latency, improves reliability, and enables parallel execution in GitHub Actions while maintaining a single-command local verification workflow.

**Primary Goal**: Fix `test:ci` failing in GitHub Actions by separating concerns — unit tests run immediately; E2E waits for server startup and runs headless.

**Technical Approach**: Create 2-3 GitHub Actions workflows (`.github/workflows/`) for unit/coverage and E2E testing, update `pnpm test:ci` script to manage server lifecycle locally.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 18+, Next.js 16

**Primary Dependencies**: Vitest v4.1.7, React Testing Library v16.3.2, Cypress v15.16.0, pnpm v8+, GitHub Actions (standard)

**Storage**: N/A (configuration only, no data model)

**Testing**: Vitest (unit), Cypress (E2E), coverage via v8

**Target Platform**: GitHub Actions runners (ubuntu-latest), local dev machines (Linux/macOS/Windows)

**Project Type**: Next.js web application with CI/CD configuration

**Performance Goals**: Unit tests <2min, E2E tests <5min, combined local <10min, CI workflows run in parallel

**Constraints**: Dev server startup <10s, E2E waits <30s for server readiness, Cypress runs headless only in CI

**Scale/Scope**: 2-3 GitHub Actions workflows, 1 updated npm script, ~50 lines YAML config total

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

**Status**: ✓ PASS — No constitution constraints apply to CI/CD workflow configuration. Feature is approved to proceed.

**Applicable Principles** (from CLAUDE.md):

- Test-driven development (already established via 004-setup-test-suite)
- pnpm exclusive package manager (must use pnpm for all scripts)
- Git workflow: feature branches, semantic commits (applies to this feature branch)

## Project Structure

### Documentation (this feature)

```text
specs/005-segregate-test-workflows/
├── plan.md              # This file (/speckit-plan command output)
├── spec.md              # Feature specification
├── checklists/
│   └── requirements.md  # Quality validation checklist
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
.github/workflows/
├── test-unit.yml        # Unit tests + coverage (NEW)
├── test-e2e.yml         # E2E tests with server (NEW)
└── [ci.yml]             # May update existing CI config

package.json
├── scripts.test            # Existing (no change)
├── scripts.test:watch      # Existing (no change)
├── scripts.test:coverage   # Existing (no change)
├── scripts.test:e2e        # Existing (no change)
└── scripts.test:ci         # UPDATE to manage server lifecycle

__tests__/
├── examples/unit/         # Existing
├── examples/e2e/          # Existing
└── [no changes]

src/
└── [no changes - this is config-only]
```

**Structure Decision**: Configuration-first approach. No new source code directories; all changes are GitHub Actions YAML workflows + updated npm script. Workflows reference existing test commands already defined in 004-setup-test-suite.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation                  | Why Needed         | Simpler Alternative Rejected Because |
| -------------------------- | ------------------ | ------------------------------------ |
| [e.g., 4th project]        | [current need]     | [why 3 projects insufficient]        |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient]  |
