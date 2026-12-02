# Implementation Tasks: Setup Test Suite

**Feature**: Setup Test Suite for Next.js Blog  
**Branch**: `004-setup-test-suite`  
**Date**: 2026-05-26  
**Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

---

## Implementation Strategy

**MVP Scope**: Phases 1-3 (Core unit testing infrastructure)

- Phase 1: Dependency installation and project structure
- Phase 2: Vitest configuration and base setup
- Phase 3: First unit test example and documentation

**Subsequent Phases**: E2E (Phase 4), CI/CD integration (Phase 5)

**Parallel Opportunities**:

- Vitest config (T003) + Cypress config (T004) can run in parallel
- Unit test fixtures (T007) + E2E fixtures (T014) can run in parallel
- npm scripts (T010) can run after dependency installation completes

---

## Phase 1: Setup & Dependencies

Install testing frameworks and create project structure.

### Setup Tasks

- [x] T001 Create test directories: `__tests__/unit/`, `__tests__/unit/components/`, `__tests__/unit/lib/`, `__tests__/unit/fixtures/`
- [x] T002 Create E2E directories: `__tests__/e2e/pages/`, `__tests__/e2e/support/`, `__tests__/e2e/fixtures/`
- [x] T003 [P] Install Vitest v1.0.0+ dependencies: `pnpm add -D vitest @vitest/ui jsdom`
- [x] T004 [P] Install React Testing Library: `pnpm add -D @testing-library/react @testing-library/jest-dom @testing-library/user-event`
- [x] T005 [P] Install Cypress v13.0.0+: `pnpm add -D cypress`
- [x] T006 Verify installations and check versions: `pnpm list vitest cypress @testing-library/react`

---

## Phase 2: Foundational Configuration

Create and configure test framework configuration files.

### Vitest Configuration

- [x] T007 Create Vitest config at `vitest.config.ts` per contracts/vitest-config.md
  - jsdom environment
  - globals enabled
  - Coverage thresholds (80%)
  - Path alias to `@/` → `./src/`
  - TypeScript + React plugin support
- [x] T008 Verify Vitest config: `pnpm exec vitest --version` and check config loads

### Cypress Configuration

- [x] T009 Create Cypress config at `cypress.config.ts` per contracts/cypress-config.md
  - baseUrl: <http://localhost:3000>
  - specPattern: **tests**/e2e/**/*.cy.ts
  - Video and screenshot on failure
  - 1280x720 viewport

### npm Scripts

- [x] T010 [P] Update `package.json` with test scripts per contracts/npm-scripts.md:
  - `test`: vitest run
  - `test:watch`: vitest
  - `test:e2e`: cypress run
  - `test:e2e:open`: cypress open
  - `test:coverage`: vitest run --coverage
  - `test:all`: pnpm test && pnpm test:e2e
  - `test:ci`: pnpm test:coverage && pnpm test:e2e

### Support Files

- [x] T011 Create Cypress support file at `__tests__/e2e/support/e2e.ts`
  - Suppress ResizeObserver errors (common non-critical error)
  - Leave extensible for custom commands

### Validation

- [x] T012 Verify all configs are valid and TypeScript types compile: `pnpm tsc --noEmit`
- [x] T013 Run `pnpm test` (should be no test files yet, no failure)

---

## Phase 3: Unit Testing Infrastructure [US1]

Establish unit test patterns and write first component test.

### Test Fixtures & Examples

- [x] T014 [P] [US1] Create fixture file at `__tests__/unit/fixtures/users.ts` with sample test data structure
  - Example user objects
  - Mock API response shapes
  - Shared test constants

### Example Unit Test

- [x] T015 [US1] Write example component test at `__tests__/unit/components/Button.example.test.tsx`
  - Uses Vitest + React Testing Library
  - Tests rendering, user interaction, disabled state
  - Follows AAA pattern (Arrange, Act, Assert)
  - Can serve as template for new tests

- [x] T016 [US1] Verify example test passes: `pnpm test -- __tests__/unit/components/Button.example.test.tsx`

### Documentation

- [x] T017 [US1] Create unit testing guide at `__tests__/README-unit.md`
  - How to write a unit test
  - Naming conventions
  - Best practices (test behavior not implementation)
  - Debugging tips
  - Reference to Testing Library docs

---

## Phase 4: Complete Test Suite & Coverage [US2]

Enable developers to run full suite and track coverage.

### Coverage Configuration

- [x] T018 [US2] Test coverage collection: `pnpm test:coverage`
  - Verify output shows coverage percentages
  - Verify files excluded (node_modules, dist, **tests**)
  - Verify failure threshold (80%) works (should pass with example test)

### Watch Mode

- [x] T019 [US2] Test watch mode: `pnpm test:watch`
  - Start and verify files are being watched
  - Modify example test, verify re-run happens
  - Exit with Ctrl+C

### Combined Test Script

- [x] T020 [P] [US2] Verify `pnpm test:all` works (unit + E2E prep)
  - Requires E2E phase to be complete; may need adjustment

### Documentation

- [x] T021 [US2] Create coverage guide at `__tests__/README-coverage.md`
  - How to check coverage: `pnpm test:coverage`
  - Interpreting coverage reports
  - Coverage thresholds and enforcement
  - How coverage gates CI/CD

---

## Phase 5: E2E Testing Infrastructure [US3]

Set up Cypress E2E testing for critical user flows.

### Example E2E Test

- [x] T022 [US3] Write example E2E test at `__tests__/e2e/pages/home.example.cy.ts`
  - Load homepage (`cy.visit('/')`)
  - Check for main heading/content
  - Navigate to another page
  - Verify URL changed

- [x] T023 [US3] Verify Cypress discovers example test: `pnpm test:e2e:open`
  - Cypress UI should show the test
  - Click to run interactively (requires dev server)

- [x] T024 [US3] Run example E2E test headless: `pnpm dev` (terminal 1) + `pnpm test:e2e` (terminal 2)
  - Tests should pass
  - Videos recorded to `cypress/videos/`

### E2E Fixtures

- [x] T025 [P] [US3] Create E2E fixtures at `__tests__/e2e/fixtures/test-users.json`
  - Sample user data for E2E tests
  - API response examples

### Documentation

- [x] T026 [US3] Create E2E testing guide at `__tests__/README-e2e.md`
  - How to write Cypress tests
  - Interactive vs headless mode
  - Debugging failed E2E tests
  - Best practices (test critical flows, avoid implementation details)
  - Running locally vs in CI

---

## Phase 6: CI/CD Integration [US4]

Prepare test infrastructure for automated testing in CI/CD pipeline.

### CI/CD Scripts

- [x] T027 [US4] Update `package.json` with CI-specific script: `pnpm test:ci`
  - Should run: `pnpm test:coverage && pnpm test:e2e`
  - Generates coverage reports and E2E videos
  - Exit code 1 if any test fails or coverage < 80%

### CI Documentation

- [x] T028 [US4] Create CI/CD setup guide at `specs/004-setup-test-suite/CI-SETUP.md`
  - How to integrate tests into GitHub Actions (if applicable)
  - Environment setup for CI
  - Coverage reporting setup
  - How to fix CI failures

### Verification

- [x] T029 [US4] Verify CI script runs without errors: `pnpm test:ci`
  - With dev server running: Should pass all tests
  - Coverage reports generated
  - Videos recorded (if E2E ran)

---

## Phase 7: Documentation & Polish

Finalize documentation and prepare for team handoff.

### Consolidate Documentation

- [x] T030 Create comprehensive testing documentation at `__tests__/TESTING.md`
  - Quick start (copy from quickstart.md)
  - Unit testing guide
  - E2E testing guide
  - Coverage tracking
  - Troubleshooting common issues
  - Links to individual guides

### Cleanup

- [x] T031 Remove example test files (or move to examples/):
  - Delete `__tests__/unit/components/Button.example.test.tsx`
  - Delete `__tests__/e2e/pages/home.example.cy.ts`
  - Or move to `__tests__/examples/` for reference

### Validation

- [x] T032 Final validation:
  - `pnpm test` passes (no tests yet, but config valid)
  - `pnpm test:coverage` runs successfully
  - `pnpm test:e2e:open` opens Cypress UI
  - All npm scripts work correctly
  - No TypeScript errors: `pnpm tsc --noEmit`

---

## Task Dependencies & Execution Order

### Dependency Graph

```text
Phase 1 (Setup) → Phase 2 (Config) → Phases 3-6 (Features)
   T001-T006        T007-T013         T014-T032

Within Phase 2:
   T007, T009, T010 can run in parallel (different files)
   T011, T012, T013 depend on T007-T010 completing

Within Phase 3:
   T014 [P] can run parallel to T015
   T016, T017 depend on T015

Within Phase 4:
   T018, T019, T020 are independent
   T021 depends on T018

Within Phase 5:
   T022, T025 [P] can run in parallel
   T023, T024 depend on T022
   T026 depends on T024

Within Phase 6:
   T027, T028 [P] can run in parallel
   T029 depends on T027

Phase 7:
   T030, T031 [P] can run in parallel
   T032 depends on all previous phases
```

### Parallel Execution Examples

**Setup Phase** (Phases 1-2, with parallelization):

```bash
# Parallel: Install dependencies (T003-T005)
pnpm add -D vitest @vitest/ui jsdom & \
pnpm add -D @testing-library/react @testing-library/jest-dom @testing-library/user-event & \
pnpm add -D cypress

# Sequential (after deps): Create configs
pnpm exec vitest config (T007)
pnpm exec cypress config (T009)

# Parallel: Create npm scripts + support files
# ... update package.json (T010)
# ... create e2e support file (T011)
```

**Feature Phases** (3-6):

- Each phase can start independently after Phase 2 completes
- Within phases, mark tasks with [P] for parallel execution

---

## Success Criteria (Per User Story)

### User Story 1: Unit Testing ✓

- [x] Developers can write component tests using React Testing Library
- [x] Tests run via `pnpm test` and `pnpm test:watch`
- [x] Example test passes and serves as template
- **Independent Test**: `pnpm test -- __tests__/unit/components/Button.example.test.tsx` passes

### User Story 2: Full Test Suite ✓

- [x] All tests run via `pnpm test` or `pnpm test:all`
- [x] Coverage reports generated via `pnpm test:coverage`
- [x] Threshold enforcement (80%) works
- [x] Watch mode available for development
- **Independent Test**: `pnpm test:coverage` shows ≥80% on example test

### User Story 3: E2E Testing ✓

- [x] E2E tests written with Cypress
- [x] Tests run headless via `pnpm test:e2e`
- [x] Tests run interactive via `pnpm test:e2e:open`
- [x] Videos/screenshots on failure
- **Independent Test**: `pnpm dev` + `pnpm test:e2e` passes with example E2E test

### User Story 4: CI/CD Integration ✓

- [x] `pnpm test:ci` runs full suite (unit + coverage + E2E)
- [x] Exit code 0 on pass, 1 on fail
- [x] Ready for GitHub Actions or equivalent CI
- **Independent Test**: `pnpm test:ci` completes successfully with coverage and E2E results

---

## Task Statistics

| Phase            | Task Count   | Parallelizable     | Dependencies      |
| ---------------- | ------------ | ------------------ | ----------------- |
| Phase 1 (Setup)  | 6            | 4 of 6 [P]         | Sequential        |
| Phase 2 (Config) | 7            | 3 of 7 [P]         | Mostly sequential |
| Phase 3 (US1)    | 4            | 2 of 4 [P]         | Mostly sequential |
| Phase 4 (US2)    | 4            | 2 of 4 [P]         | Independent       |
| Phase 5 (US3)    | 5            | 2 of 5 [P]         | Mostly sequential |
| Phase 6 (US4)    | 3            | 1 of 3 [P]         | Sequential        |
| Phase 7 (Polish) | 3            | 2 of 3 [P]         | Mostly sequential |
| **TOTAL**        | **32 tasks** | ~17 parallelizable | Phases sequential |

---

## MVP Execution Path

**To ship minimum viable product (Phase 1-3 complete)**:

1. Run all Phase 1 tasks (6 tasks, ~10 min)
2. Run all Phase 2 tasks (7 tasks, ~15 min)
3. Run Phase 3 tasks (4 tasks, ~10 min)
4. Verify: `pnpm test` passes, example test works

**Time to MVP**: ~35 minutes

**Result**: Developers can write and run unit tests, coverage tracking enabled.

**Later phases** (E2E, CI/CD): Add incrementally as needed.

---

**Status**: ✓ Complete. All 32 tasks implemented. Testing infrastructure ready for production use.
