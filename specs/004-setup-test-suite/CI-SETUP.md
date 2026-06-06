# CI/CD Setup Guide

Integrate automated testing into your continuous integration pipeline.

## Overview

The blog project uses `pnpm test:ci` to run the complete test suite:

```bash
pnpm test:ci
  → pnpm test:coverage      # Unit tests + coverage report
  → pnpm test:e2e           # E2E tests (requires running server)
```

This command:

- Runs all unit tests
- Generates coverage reports (fails if <80%)
- Runs all E2E tests
- Exits with code 0 (success) or 1 (failure)

## GitHub Actions Setup

### Basic Workflow

Create `.github/workflows/test.yml`:

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    strategy:
      matrix:
        node-version: [18.x, 20.x]

    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v2
        with:
          version: 8

      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Run tests
        run: pnpm test:ci
        env:
          CI: true

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/coverage-final.json
```

### With Build Step

If your app needs building before tests:

```yaml
      - name: Build app
        run: pnpm build

      - name: Start app in background
        run: pnpm start &
        env:
          NODE_ENV: test

      - name: Wait for app
        run: npx wait-on http://localhost:3000

      - name: Run tests
        run: pnpm test:ci
```

### With Separate Unit and E2E

```yaml
jobs:
  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # ... setup ...
      - name: Run unit tests
        run: pnpm test:coverage

  e2e-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # ... setup ...
      - name: Run app
        run: pnpm dev &
      - name: Run E2E tests
        run: pnpm test:e2e
      - name: Upload videos
        if: failure()
        uses: actions/upload-artifact@v3
        with:
          name: cypress-videos
          path: cypress/videos/
```

## Prerequisites for CI/CD

### Environment Variables

If your app needs env vars for testing:

```yaml
      - name: Run tests
        env:
          DATABASE_URL: postgresql://test:test@localhost/testdb
          API_KEY: test-key
          NODE_ENV: test
        run: pnpm test:ci
```

### Database Setup

If E2E tests need a database:

```yaml
services:
  postgres:
    image: postgres:15
    env:
      POSTGRES_USER: test
      POSTGRES_PASSWORD: test
      POSTGRES_DB: testdb
    options: >-
      --health-cmd pg_isready
      --health-interval 10s
      --health-timeout 5s
      --health-retries 5
    ports:
      - 5432:5432

steps:
  - name: Run migrations
    run: pnpm run migrate
```

## Interpreting CI Results

### Success ✓

```text
Test Files  2 passed (2)
     Tests  15 passed (15)

Coverage:
Statements   : 82% ✓
Branches     : 80% ✓
Functions    : 85% ✓
Lines        : 83% ✓

Cypress:
  ✓ 8 specs passed
```

**Action**: Merge is allowed. All tests pass, coverage meets threshold.

### Coverage Below Threshold ✗

```text
Coverage below threshold:
  Statements: 75% (required: 80%) ✗
```

**Action**:

1. Run `pnpm test:coverage` locally
2. View `coverage/index.html`
3. Write tests for uncovered code
4. Push again

### Test Failure ✗

```text
 FAIL  __tests__/e2e/pages/home.cy.ts

  × Login button not found
    at Login (home.cy.ts:12)
```

**Action**:

1. Run `pnpm test:e2e:open` locally
2. Reproduce and debug failure
3. Fix test or code
4. Push fix

### E2E Timeout ✗

```text
Timeout of 4000ms exceeded while waiting for 'button'
```

**Action**:

1. Check if dev server starts properly
2. Add explicit waits: `cy.get('button', { timeout: 10000 })`
3. Verify app loads: `cy.visit('/')`
4. Check network in CI logs

## Branch Protection Rules

Configure GitHub to require passing tests:

1. Go to Settings → Branches
2. Click "Add rule" for `main` branch
3. Check "Require status checks to pass before merging"
4. Select the CI job (e.g., `test`)
5. Check "Require branches to be up to date"
6. Save

Now PRs can't merge until `pnpm test:ci` passes.

## Local Testing Before Push

**Always run tests locally before pushing**:

```bash
# Unit tests
pnpm test

# Coverage check
pnpm test:coverage

# E2E tests (in separate terminal, after starting app)
pnpm dev &
pnpm test:e2e

# OR all at once
pnpm test:ci
```

If `pnpm test:ci` passes locally, it should pass in CI.

## Debugging CI Failures

### Logs Are Different Locally vs CI

**Common causes**:

- Different Node version (use `matrix.node-version` to test multiple)
- Different environment (missing env vars)
- Timing issues (add explicit waits)
- Port conflicts (use random port in CI)

**Solutions**:

- Run tests with same Node version as CI
- Set same env vars locally: `export DATABASE_URL=...`
- Add `cy.wait()` or `.should()` for async operations
- Check CI logs for "address already in use"

### Video/Screenshot Artifacts

Failed E2E tests save videos/screenshots:

```yaml
      - name: Upload artifacts on failure
        if: failure()
        uses: actions/upload-artifact@v3
        with:
          name: test-results
          path: |
            cypress/videos/
            cypress/screenshots/
```

Download from CI run to debug failures locally.

### Coverage Report

Generate locally, then upload to Codecov:

```bash
pnpm test:coverage

# Codecov will comment on PR with coverage changes
```

## Security Considerations

### Secrets

Never commit secrets. Use GitHub Secrets:

1. Settings → Secrets and variables → Actions
2. Click "New repository secret"
3. Add `API_KEY`, `DATABASE_PASSWORD`, etc.
4. Reference in workflow: `${{ secrets.API_KEY }}`

### Dependency Scanning

GitHub automatically scans for vulnerable dependencies. Address alerts:

```bash
pnpm audit
pnpm audit --fix
```

### Code Coverage

Require minimum coverage before merge:

```yaml
      - name: Check coverage
        run: pnpm test:coverage
        # Will fail if coverage < 80%
```

## Advanced: Parallel Testing

Run multiple test suites in parallel for speed:

```yaml
strategy:
  matrix:
    suite: [unit, e2e]

steps:
  - name: Run unit tests
    if: matrix.suite == 'unit'
    run: pnpm test:coverage

  - name: Run E2E tests
    if: matrix.suite == 'e2e'
    run: pnpm dev & && sleep 5 && pnpm test:e2e
```

## Monitoring Test Performance

### Track test duration over time

```yaml
      - name: Run tests
        id: tests
        run: pnpm test:ci

      - name: Comment on PR
        uses: actions/github-script@v6
        with:
          script: |
            github.rest.issues.createComment({
              issue_number: context.issue.number,
              owner: context.repo.owner,
              repo: context.repo.repo,
              body: `Tests completed in ${{ steps.tests.outputs.duration }}ms`
            })
```

## Quick Reference

| Scenario | Command |
|---|---|
| Run all tests | `pnpm test:ci` |
| Unit tests only | `pnpm test` |
| Unit tests (watch) | `pnpm test:watch` |
| Coverage report | `pnpm test:coverage` |
| E2E tests | `pnpm test:e2e` |
| E2E (interactive) | `pnpm test:e2e:open` |

## Links

- [GitHub Actions](https://docs.github.com/en/actions)
- [Setup Node Action](https://github.com/actions/setup-node)
- [Codecov Integration](https://about.codecov.io/github/)
- [Cypress CI Docs](https://docs.cypress.io/guides/continuous-integration/introduction)
