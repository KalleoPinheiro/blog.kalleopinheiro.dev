# Feature Specification: CI/CD Test Strategy Segregation

**Feature Branch**: `005-segregate-test-workflows`

**Created**: 2026-05-26

**Status**: Draft

**Input**: User feedback: "test:ci does not run well in GitHub Actions workflows. Need either headless with server wait, or separate workflows for different test strategies."

## User Scenarios & Testing

### User Story 1 - Separate Unit Tests & Coverage (Priority: P1)

Unit tests and coverage checks are fast, require no server, and can run independently. DevOps engineers need a dedicated workflow that runs these checks without waiting for app startup.

**Why this priority**: Unit tests provide immediate feedback on code correctness and can be run on every commit. No server dependency = faster feedback loop.

**Independent Test**: GitHub Actions workflow runs `pnpm test:coverage` successfully, fails if coverage < 80%, completes in <2 minutes without server startup.

**Acceptance Scenarios**:

1. **Given** code is pushed to branch, **When** GitHub Actions CI runs, **Then** unit tests execute immediately without waiting for server
2. **Given** unit tests pass, **When** coverage check runs, **Then** workflow fails if coverage < 80%
3. **Given** all unit tests pass, **When** workflow completes, **Then** results are available in <2 minutes

---

### User Story 2 - Separate E2E Tests with Headless Server (Priority: P2)

E2E tests require a running app but should start the server automatically in headless mode. Developers need confidence that critical user flows work end-to-end, without manual server startup.

**Why this priority**: Catches integration bugs that unit tests miss. Critical for production confidence.

**Independent Test**: GitHub Actions workflow starts dev server in background, waits for readiness, runs Cypress in headless mode, captures videos on failure, cleans up server on completion.

**Acceptance Scenarios**:

1. **Given** unit tests pass in prior workflow, **When** E2E workflow triggers, **Then** dev server starts in background
2. **Given** server is starting, **When** startup completes, **Then** workflow waits for `localhost:3000` to be accessible
3. **Given** server is ready, **When** Cypress tests run, **Then** tests execute in headless mode without UI
4. **Given** E2E test fails, **When** workflow completes, **Then** video artifacts are uploaded for debugging
5. **Given** E2E tests complete, **When** workflow cleans up, **Then** dev server process is terminated

---

### User Story 3 - Combined Local Test Command (Priority: P3)

Developers need a single command (`pnpm test:ci`) that runs all tests locally for validation before pushing. Should be idempotent and handle server startup automatically.

**Why this priority**: Improves developer experience — catch issues locally before CI, reduce feedback loop time.

**Independent Test**: Running `pnpm test:ci` locally starts server, runs unit tests + coverage, runs E2E tests, provides clear exit code (0 = pass, 1 = fail).

**Acceptance Scenarios**:

1. **Given** developer runs `pnpm test:ci`, **When** command starts, **Then** dev server starts in background if not running
2. **Given** server is ready, **When** test suites run, **Then** both unit and E2E tests execute
3. **Given** tests complete, **When** exit code is returned, **Then** 0 on all pass, 1 if any fail
4. **Given** command completes, **When** cleanup occurs, **Then** dev server is stopped

---

### Edge Cases

- What happens if dev server fails to start (port conflict, build error)? Workflow should fail with clear error message.
- What if E2E tests timeout waiting for server (>30s)? Workflow should fail with timeout error, not hang indefinitely.
- What happens if Cypress process dies unexpectedly? Workflow should capture exit code and fail appropriately.
- How to handle flaky E2E tests (network timeouts, timing issues)? Workflow should allow retry configuration.

## Requirements

### Functional Requirements

- **FR-001**: GitHub Actions workflow MUST segregate unit tests from E2E tests into separate jobs/workflows
- **FR-002**: Unit test workflow MUST run `pnpm test` and `pnpm test:coverage` without starting dev server
- **FR-003**: E2E test workflow MUST start dev server in background automatically
- **FR-004**: E2E workflow MUST wait for `localhost:3000` to be accessible before running Cypress (with timeout protection)
- **FR-005**: E2E workflow MUST run Cypress in headless mode (no UI browser)
- **FR-006**: E2E workflow MUST capture and upload videos/screenshots on test failure
- **FR-007**: E2E workflow MUST clean up dev server process after tests complete (success or failure)
- **FR-008**: Local `pnpm test:ci` MUST support running all tests with automatic server management
- **FR-009**: Workflows MUST provide clear error messages when tests fail
- **FR-010**: Both workflows MUST respect existing npm/pnpm script conventions and not duplicate logic
- **FR-011**: Workflows MUST set appropriate environment variables (CI=true, NODE_ENV=test if needed)

### Key Entities

- **Unit Test Workflow**: GitHub Actions job that runs Vitest + coverage checks, independent of server
- **E2E Test Workflow**: GitHub Actions job that manages server lifecycle and runs Cypress tests
- **Local CI Script** (`pnpm test:ci`): npm script that orchestrates full test suite locally with automatic server startup/shutdown
- **Dev Server Process**: Next.js dev server running on localhost:3000, managed by E2E workflow or local script

## Success Criteria

### Measurable Outcomes

- **SC-001**: Unit test workflow completes in <2 minutes (without E2E overhead)
- **SC-002**: E2E workflow completes in <5 minutes (including server startup + test execution)
- **SC-003**: Combined local test command (`pnpm test:ci`) completes in <10 minutes on developer machine
- **SC-004**: 100% of unit tests pass and coverage ≥80% before E2E tests execute
- **SC-005**: E2E tests fail gracefully with clear error messages when server fails to start (timeout < 30s)
- **SC-006**: GitHub Actions CI/CD pipeline shows separate results for unit vs E2E test execution
- **SC-007**: Developers can run full test suite locally before pushing, achieving same success/failure as CI
- **SC-008**: No manual server startup required for developers running `pnpm test:ci` or in GitHub Actions

## Assumptions

- Dev server build time is <10 seconds (reasonable for Next.js in CI)
- `localhost:3000` is the standard port (not configurable per environment in this spec)
- E2E tests are resilient to timing and don't require hard waits (use Cypress' built-in waits)
- GitHub Actions runners have sufficient resources to run Node.js dev server + Cypress in parallel
- Existing `.github/workflows/` structure exists; workflows will be added to this directory
- pnpm and Node.js are already installed in CI environment (via existing setup)
- Test database/environment is not needed; E2E tests work against in-memory/dev state
