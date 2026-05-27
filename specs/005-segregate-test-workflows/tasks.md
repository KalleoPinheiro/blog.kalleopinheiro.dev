# Tasks: CI/CD Test Strategy Segregation

**Input**: Design documents from `/specs/005-segregate-test-workflows/`

**Prerequisites**: plan.md (required), spec.md (required for user stories)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [x] T001 Review existing test infrastructure and GitHub Actions setup
- [x] T002 Plan server health check strategy for CI environments

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T003 Create server health check utility script in `.github/scripts/wait-for-server.sh` (with 30s timeout, 500ms polling)
- [x] T004 Create server startup/shutdown utilities for local testing orchestration in scripts/ directory
- [x] T005 Document GitHub Actions workflow environment setup (pnpm caching, Node.js version, CI=true env var)
- [x] T006 [P] Test server startup failure scenarios (port conflict, build error) and document graceful failure behavior for GitHub Actions workflows

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Separate Unit Tests & Coverage (Priority: P1) 🎯 MVP

**Goal**: Create a dedicated GitHub Actions workflow that runs unit tests and coverage checks without server dependencies

**Independent Test**: GitHub Actions workflow runs `pnpm test:coverage` successfully, fails if coverage < 80%, completes in <2 minutes

### Implementation for User Story 1

- [x] T007 [US1] Create `.github/workflows/test-unit.yml` with unit test job configuration
- [x] T008 [US1] Configure test-unit.yml to run `pnpm install` and `pnpm test:coverage` with coverage threshold enforcement (≥80%)
- [x] T009 [US1] Add environment variable CI=true to test-unit.yml workflow
- [x] T010 [US1] Configure pnpm caching in test-unit.yml for faster installs
- [x] T011 [US1] Add workflow trigger configuration (on: push, pull_request) in test-unit.yml
- [x] T012 [US1] Test test-unit.yml locally by pushing to branch and verifying GitHub Actions execution

**Checkpoint**: User Story 1 (US1) complete - unit tests run independently in CI without server dependencies

---

## Phase 4: User Story 2 - Separate E2E Tests with Headless Server (Priority: P2)

**Goal**: Create a dedicated GitHub Actions workflow that manages server lifecycle and runs Cypress E2E tests in headless mode

**Independent Test**: GitHub Actions workflow starts dev server, waits for readiness (<30s timeout), runs Cypress tests headless, captures videos on failure, cleans up server

### Implementation for User Story 2

- [x] T013 [P] [US2] Create `.github/workflows/test-e2e.yml` with E2E test job configuration in .github/workflows/
- [x] T014 [US2] Configure test-e2e.yml to run `pnpm install` and build dev server
- [x] T015 [US2] Add server startup step with `pnpm dev &` (background process) in test-e2e.yml
- [x] T016 [US2] Integrate server health check script in test-e2e.yml using `.github/scripts/wait-for-server.sh` with 30s timeout
- [x] T017 [US2] Configure Cypress execution in headless mode (`cypress run --headless`) in test-e2e.yml
- [x] T018 [US2] Document error message strategy in test-e2e.yml comments: GitHub Actions annotation format + stdout logging for both server startup failures and test failures
- [x] T019 [US2] Configure Cypress retry strategy in test-e2e.yml for flaky test tolerance (e.g., `cypress run --retries 2` for CI) with documentation
- [x] T020 [US2] Add artifact capture configuration for Cypress videos/screenshots on test failure in test-e2e.yml
- [x] T021 [US2] Add server cleanup step (kill dev server process) to test-e2e.yml with error handling
- [x] T022 [US2] Configure environment variables (CI=true, CYPRESS_HEADLESS=true) in test-e2e.yml
- [x] T023 [US2] Add workflow trigger configuration (on: push, pull_request) in test-e2e.yml
- [x] T024 [US2] Test test-e2e.yml locally by pushing to branch and verifying GitHub Actions execution with artifact uploads

**Checkpoint**: User Story 2 (US2) complete - E2E tests run independently with automated server management

---

## Phase 5: User Story 3 - Combined Local Test Command (Priority: P3)

**Goal**: Update the local `pnpm test:ci` script to orchestrate all tests (unit + E2E) with automatic server lifecycle management

**Independent Test**: Running `pnpm test:ci` locally runs unit tests, starts server, runs E2E tests, stops server, returns exit code 0 on all pass or 1 on any fail

### Implementation for User Story 3

- [x] T025 [P] [US3] Create local server orchestration script in `scripts/start-server.sh` (starts Next.js dev server, outputs ready signal)
- [x] T026 [P] [US3] Create local server shutdown script in `scripts/stop-server.sh` (kills dev server process, handles cleanup)
- [x] T027 [US3] Update `package.json` test:ci script to: start server, run unit tests, run E2E tests, stop server, return appropriate exit code
- [x] T028 [US3] Add error handling to test:ci script (server startup failure, unit test failure, E2E test failure - all must fail fast)
- [x] T029 [US3] Test test:ci locally by running `pnpm test:ci` and verifying all tests run and server starts/stops correctly
- [x] T030 [US3] Verify test:ci output matches GitHub Actions behavior (same test commands, same server startup/shutdown)

**Checkpoint**: User Story 3 (US3) complete - developers can run full test suite locally with single command

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements and validation across all user stories

- [x] T031 [P] Add documentation to `.github/workflows/test-unit.yml` explaining unit test workflow (comments, purpose, triggers)
- [x] T032 [P] Add documentation to `.github/workflows/test-e2e.yml` explaining E2E workflow (comments, purpose, triggers, artifact retention policy for 30-day GitHub default)
- [x] T033 [P] Update `README.md` or docs with local testing instructions (how to run `pnpm test:ci`, expected behavior, troubleshooting)
- [x] T034 [P] Create troubleshooting guide for common issues: server startup failure, E2E timeout, artifact not captured
- [x] T035 Verify GitHub Actions shows separate results for unit vs E2E test execution (SC-006)
- [x] T036 Validate that developers can run `pnpm test:ci` locally and get identical results to CI (SC-007)
- [x] T037 Confirm E2E tests fail gracefully with clear error messages on server startup failure (SC-005)
- [x] T038 Test edge cases in GitHub Actions: server port conflict (verify CI fails gracefully), Cypress process interruption (verify cleanup), timeouts (verify <30s threshold). Document which edge cases are tested via CI vs manual local testing

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - starts immediately
- **Foundational (Phase 2)**: Depends on Setup - **BLOCKS all user stories**
- **User Stories (Phase 3-5)**: All depend on Foundational phase
  - US1 (P1): Can run standalone, no dependencies on US2/US3
  - US2 (P2): Can run standalone, no dependencies on US1/US3
  - US3 (P3): Can run standalone, no dependencies on US1/US2
  - All three stories are independent and can be implemented in parallel
- **Polish (Phase 6)**: Depends on all user stories being complete

### Within Each User Story

- Implementation tasks build on each other (e.g., T007→T008→T009)
- Testing happens after workflows are configured
- Server health check (T003) and startup failure testing (T006) required before E2E implementation

### Parallel Opportunities

**After Phase 2 (Foundational) completion:**

- US1 implementation (T007-T012) can run in parallel with US2 (T013-T024) and US3 (T025-T030)
- T025 and T026 in US3 can run in parallel (different scripts)
- T031-T034 in Polish can run in parallel (different docs)

**Example parallel execution:**

```bash
# All user stories can start after Phase 2:
Developer A: US1 tasks (T007-T012)
Developer B: US2 tasks (T013-T024)
Developer C: US3 tasks (T025-T030)

# After all stories, Polish tasks run in parallel:
Dev A: T031 (test-unit.yml docs)
Dev B: T032 (test-e2e.yml docs)
Dev C: T033 (README updates)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001-T002)
2. Complete Phase 2: Foundational (T003-T006)
3. Complete Phase 3: User Story 1 (T007-T012, unit test workflow)
4. **STOP and VALIDATE**: Verify test-unit.yml runs successfully in GitHub Actions
5. Deploy/verify with team

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add US1 (unit workflow) → Test in CI → Validate
3. Add US2 (E2E workflow) → Test in CI → Validate
4. Add US3 (local script) → Test locally → Validate
5. Add Polish → Final documentation and edge case handling

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together (6 tasks: T001-T006)
2. Once Foundational is done:
   - Developer A: US1 (unit test workflow) - 6 tasks (T007-T012)
   - Developer B: US2 (E2E test workflow) - 12 tasks (T013-T024)
   - Developer C: US3 (local test:ci script) - 6 tasks (T025-T030)
3. Stories complete and can be integrated independently
4. Polish tasks run in parallel after all stories complete (T031-T038)

---

## Success Criteria Validation

After task completion, verify against spec success criteria:

- [ ] **SC-001**: Unit test workflow completes in <2 minutes (verified in T012)
- [ ] **SC-002**: E2E workflow completes in <5 minutes (verified in T024)
- [ ] **SC-003**: Local test:ci completes in <10 minutes (verified in T029)
- [ ] **SC-004**: Coverage ≥80% enforced in unit workflow (configured in T008)
- [ ] **SC-005**: E2E fails gracefully on server startup failure (tested in T037)
- [ ] **SC-006**: Separate results in GitHub Actions (verified in T035)
- [ ] **SC-007**: Local test:ci mirrors CI behavior (verified in T036)
- [ ] **SC-008**: No manual server startup required (automated in T025-T030)

---

## Notes

- [P] tasks = different files, no dependencies within the phase
- [Story] label maps task to specific user story for traceability
- Each user story is independently completable and testable
- Health check script (T003) and startup failure testing (T006) are critical - all server interactions depend on them
- Error message documentation (T018) and Cypress retry strategy (T019) address spec FR-009 and edge case handling
- Server cleanup (T021) must handle both successful and failed test scenarios
- Document troubleshooting early to catch edge cases (T038)
