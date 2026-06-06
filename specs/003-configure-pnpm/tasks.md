# Tasks: Configure pnpm as Default Package Manager

**Input**: Design documents from `/specs/003-configure-pnpm/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Overview**: This feature is a configuration migration (not code development). Tasks focus on dependency migration, documentation, and CI/CD setup.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Prepare project for pnpm migration

- [x] T001 Verify current npm installation and create backup of package-lock.json in project root
- [x] T002 Install pnpm v8.x globally on development machine: `npm install -g pnpm@8`
- [x] T003 [P] Create .gitignore entries for pnpm-specific directories if not already present

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core pnpm setup that MUST be complete before any user stories begin

**⚠️ CRITICAL**: No other work can begin until this phase is complete

- [x] T004 Run `pnpm import` from existing package-lock.json to generate pnpm-lock.yaml
- [x] T005 Verify pnpm-lock.yaml is valid: `pnpm install --frozen-lockfile`
- [x] T006 Delete package-lock.json and any yarn.lock files: `rm package-lock.json` (if exists)
- [x] T007 Verify all npm scripts still work: `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm format`
- [x] T008 Commit pnpm-lock.yaml to version control with message `chore: migrate from npm to pnpm`

**Checkpoint**: pnpm is configured and working; all scripts functional

---

## Phase 3: User Story 1 - Configure Project for pnpm (Priority: P1) 🎯 MVP

**Goal**: Developers can use pnpm for all package management operations

**Independent Test**: Fresh clone + `pnpm install` resolves dependencies without errors; all scripts work

### Implementation for User Story 1

- [x] T009 [US1] Update package.json with pnpm version constraint in "engines" field (optional)
- [x] T010 [P] [US1] Create .pnpmrc configuration file in project root (if non-default settings needed)
- [x] T011 [US1] Verify dependency resolution: `pnpm ls` shows complete dependency tree
- [x] T012 [US1] Test pnpm add workflow: add a test package and verify pnpm-lock.yaml updates
- [x] T013 [US1] Test pnpm remove workflow: remove test package and verify lockfile cleanup
- [x] T014 [US1] Document pnpm workflow in CLAUDE.md (file path: ./CLAUDE.md)
- [x] T015 [US1] Commit all configuration changes with semantic commit

**Checkpoint**: User Story 1 complete - pnpm is configured and functional

---

## Phase 4: User Story 2 - Document pnpm Workflow (Priority: P2)

**Goal**: Team members and new contributors understand pnpm setup and usage

**Independent Test**: New team member reads README, successfully clones and runs `pnpm install` and `pnpm dev`

### Implementation for User Story 2

- [x] T016 [P] [US2] Create "Setup" section in README.md with pnpm installation instructions (file path: ./README.md)
- [x] T017 [P] [US2] Add "Available Scripts" section to README.md with pnpm command examples
- [x] T018 [US2] Add "Troubleshooting" section to README.md with common pnpm issues and solutions
- [x] T019 [US2] Create or update CONTRIBUTING.md with pnpm workflow guidelines (file path: ./CONTRIBUTING.md)
- [x] T020 [US2] Link to specs/003-configure-pnpm/quickstart.md in README for detailed pnpm guide
- [x] T021 [US2] Verify all documentation references use pnpm (not npm) in examples
- [x] T022 [US2] Test documentation accuracy: new developer follows README instructions end-to-end

**Checkpoint**: User Story 2 complete - documentation is comprehensive and accurate

---

## Phase 5: User Story 3 - Enforce pnpm in CI/CD (Priority: P3)

**Goal**: CI/CD pipelines use pnpm consistently and prevent lockfile conflicts

**Independent Test**: GitHub Actions workflow successfully runs `pnpm install` and `pnpm build`

### Implementation for User Story 3

- [x] T023 [P] [US3] Add GitHub Actions setup for pnpm: Create/update workflow to use pnpm/action-setup@v2 (file path: .github/workflows/ci.yml)
- [x] T024 [P] [US3] Configure pnpm caching in GitHub Actions workflow with `cache: 'pnpm'`
- [x] T025 [US3] Add lockfile validation step: `pnpm install --frozen-lockfile` in CI workflow
- [x] T026 [US3] Create GitHub Actions check for npm/yarn usage: fail if package-lock.json or yarn.lock detected
- [x] T027 [US3] Document CI/CD pnpm setup in .github/workflows/ comments or CONTRIBUTING.md
- [x] T028 [US3] Test CI workflow: Create a test branch, trigger workflow, verify pnpm usage in logs
- [x] T029 [US3] Add pre-commit hook (optional): Prevent commits with npm-specific files

**Checkpoint**: User Story 3 complete - CI/CD enforces pnpm

---

## Phase 6: Polish & Validation

**Purpose**: Final verification and cleanup

- [x] T030 [P] Run full test suite: `pnpm build` and `pnpm lint` pass without errors
- [x] T031 [P] Verify node_modules is in .gitignore: `git check-ignore -v node_modules`
- [x] T032 Create a fresh clone test: Clone repo in separate directory, run `pnpm install && pnpm build`, verify success
- [x] T033 Team walkthrough: Present pnpm workflow to team; answer questions
- [x] T034 Monitor first week: Watch for issues, respond to questions
- [x] T035 Create or update project wiki/docs with pnpm decision rationale

**Checkpoint**: Feature complete and validated

---

## Implementation Strategy

### MVP Scope (User Story 1 only)

**Minimum to ship**: Pnpm installed, lockfile generated, all scripts working

- **Tasks**: T001–T008, T009–T015
- **Effort**: ~2-3 hours
- **Risk**: Low (configuration only, no code changes)

### Incremental Delivery

1. **Phase 1-2**: Foundational setup (must complete first)
2. **Phase 3 (US1)**: Core functionality (MVP – ship this)
3. **Phase 4 (US2)**: Documentation (ship with US1 or shortly after)
4. **Phase 5 (US3)**: CI/CD (can lag; not critical for developers)
5. **Phase 6**: Polish (ongoing)

### Parallel Opportunities

- **Within Phase 1**: T001 and T002 can run in parallel
- **Within Phase 2**: T004, T005 sequential (import must complete before verify)
- **Within US1**: T009, T010, T012 parallelizable (different file updates)
- **Within US2**: T016, T017 parallelizable (different README sections)
- **Within US3**: T023, T024, T026 parallelizable (different workflow sections)

---

## Dependency Graph

```text
Phase 1 (Setup)
  └─> Phase 2 (Foundational) [BLOCKER]
        └─> Phase 3 (US1) [MVP]
        │     └─> Phase 4 (US2)
        │           └─> Phase 5 (US3)
        │                 └─> Phase 6 (Polish)
        └─> (US2, US3 can start after Phase 2, but depend on US1 completion for team use)
```

---

## Success Criteria

✅ **All tasks completed when**:

- pnpm v8+ is the exclusive package manager (npm/yarn not used)
- pnpm-lock.yaml is in version control, npm/yarn lockfiles removed
- All npm scripts work via pnpm
- README and CLAUDE.md reference pnpm
- CI/CD uses pnpm; lockfile conflicts prevented
- Team confirms workflow is clear and functional

✅ **Story 1 (MVP) complete**: Developer can `pnpm install` and run all scripts
✅ **Story 2 complete**: New contributor self-serves from README/CLAUDE.md
✅ **Story 3 complete**: CI/CD enforces pnpm-only; no mixed lockfiles possible
