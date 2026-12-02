# Contract: cypress.config.ts

**Purpose**: Define the Cypress configuration contract for E2E testing.

**File Path**: `cypress.config.ts` (project root)

## Configuration Schema

```typescript
import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:3000",
    specPattern: "__tests__/e2e/**/*.cy.ts",
    supportFile: "__tests__/e2e/support/e2e.ts",
    video: true,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 720,
    chromeWebSecurity: false, // Optional: disable CORS for local testing
  },
});
```

## Contract Requirements

### Required Fields

| Field                        | Type    | Value                          | Purpose                                 |
| ---------------------------- | ------- | ------------------------------ | --------------------------------------- |
| `e2e.baseUrl`                | string  | '<http://localhost:3000>'      | **MUST** point to dev server            |
| `e2e.specPattern`            | string  | '**tests**/e2e/**/*.cy.ts'     | **MUST** discover .cy.ts files          |
| `e2e.supportFile`            | string  | '**tests**/e2e/support/e2e.ts' | **MUST** load before each test          |
| `e2e.video`                  | boolean | true                           | **MUST** record videos for CI debugging |
| `e2e.screenshotOnRunFailure` | boolean | true                           | **MUST** capture screenshots on failure |
| `e2e.viewportWidth`          | number  | 1280                           | **MUST** be consistent desktop width    |
| `e2e.viewportHeight`         | number  | 720                            | **MUST** be consistent desktop height   |

### Optional Fields

| Field                       | Type    | Purpose                                         |
| --------------------------- | ------- | ----------------------------------------------- |
| `e2e.defaultCommandTimeout` | number  | Timeout for commands (default: 4000ms)          |
| `e2e.requestTimeout`        | number  | Timeout for HTTP requests (default: 5000ms)     |
| `e2e.responseTimeout`       | number  | Timeout for server responses (default: 30000ms) |
| `e2e.chromeWebSecurity`     | boolean | Disable CORS for local dev (use with caution)   |

## Test Discovery Contract

**Files matching** `__tests__/e2e/**/*.cy.ts` **are discovered as test specs**.

**Location**: `__tests__/e2e/` directory with `.cy.ts` extension

**Example**:

- ✓ `__tests__/e2e/pages/home.cy.ts`
- ✓ `__tests__/e2e/flows/user-signup.cy.ts`
- ✗ `__tests__/unit/components/Button.test.tsx` (unit test, not E2E)

## Support File Contract

**File**: `__tests__/e2e/support/e2e.ts`

**Purpose**: Global setup that runs before each test file

**Required Content**:

```typescript
// __tests__/e2e/support/e2e.ts
// Suppress known non-critical errors
Cypress.on("uncaught:exception", (err) => {
  // Return false to prevent Cypress from failing the test
  if (err.message.includes("ResizeObserver")) {
    return false;
  }
});
```

**Optional Content**:

- Custom Cypress commands
- Global hooks (beforeEach, afterEach)
- Test utilities

## Base URL Contract

**MUST** be `http://localhost:3000` — the Next.js dev server

**Assumptions**:

- Dev server is running before E2E tests execute
- Tests have full access to the running application
- No authentication/login required for basic tests (or handled in test setup)

## Video & Screenshot Contract

**Videos**: Recorded to `cypress/videos/` directory for failed tests

**Screenshots**: Recorded to `cypress/screenshots/` directory on failure

**CI Usage**: Attach artifacts to CI logs for debugging

## Headless Mode Contract

**For CI/CD**, Cypress runs in **headless mode**:

```bash
# CI command
pnpm exec cypress run --headless

# Equivalent to: cy open (but non-interactive)
```

**Local Development**, use **interactive mode**:

```bash
# Local dev
pnpm test:e2e:open

# Opens Cypress UI for debugging
```

## Exit Code Contract

**Success**: Exit code `0` (all tests passed)

**Failure**: Exit code `1` (one or more tests failed)

Used by CI/CD to determine pass/fail status.

## Viewport Contract

**Fixed viewport** ensures consistent rendering across runs:

- **Width**: 1280px (standard desktop)
- **Height**: 720px (common laptop screen)

**Implication**: Tests run at this fixed resolution; mobile responsive testing is separate.

---

**Status**: Production-ready. Update if base URL or test location changes.
