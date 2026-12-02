# Research Phase: Testing Setup for Next.js Blog

**Date**: 2026-05-26  
**Purpose**: Consolidate best practices and resolve configuration decisions for Vitest, React Testing Library, and Cypress

## 1. Vitest + React Testing Library Integration

### Decision

Use Vitest v1+ with jsdom environment and React Testing Library v14+ for unit/component testing.

### Rationale

- **Vitest**: Modern test runner, fast, native TypeScript support, ESM-friendly, works with existing Vite-like tooling
- **React Testing Library**: Industry standard for React component testing, encourages testing from user perspective (not implementation)
- **jsdom**: Lightweight DOM simulation sufficient for unit tests, runs in Node without browser overhead

### Configuration Approach

```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"], // Optional: shared test setup
    coverage: {
      provider: "v8", // or 'istanbul'
      reporter: ["text", "json", "html"],
      exclude: ["node_modules/", "dist/", "__tests__/"],
      lines: 80,
      functions: 80,
      branches: 80,
      statements: 80,
    },
  },
});
```

### Key Decisions

- **Test Discovery**: Files matching `**/*.test.ts`, `**/*.test.tsx` in `__tests__/` directory
- **Globals**: Use Vitest's built-in `describe`, `test`, `expect` (no separate import needed via globals flag)
- **Coverage Threshold**: 80% across all metrics; fail build if threshold not met
- **Watch Mode**: Enable default via `pnpm test --watch`

### Alternatives Considered

| Alternative             | Why Not Chosen                                                              |
| ----------------------- | --------------------------------------------------------------------------- |
| Jest                    | Slower startup; Vitest faster for monorepos and modern TS projects          |
| Testing Library (plain) | Vitest provides faster runner and better ESM support                        |
| Istanbul vs V8 coverage | V8 is faster and built-in to Node; chosen unless specific need for Istanbul |

---

## 2. Cypress E2E Testing Configuration

### Decision

Use Cypress v13+ for E2E testing with baseUrl=localhost:3000, headless mode for CI, interactive mode for development.

### Rationale

- **Cypress**: Developer-friendly, excellent debuggability, video/screenshot on failure, real browser testing
- **localhost:3000**: Standard Next.js dev server port; E2E tests hit running app
- **Headless Mode**: Runs in CI without display, reduces complexity in pipelines
- **Interactive Mode**: Developers can watch tests run, inspect elements, set breakpoints

### Configuration Approach

```typescript
// cypress.config.ts
export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:3000",
    specPattern: "__tests__/e2e/**/*.cy.ts",
    supportFile: "__tests__/e2e/support/commands.ts",
    video: true,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 720,
  },
  component: {
    devServer: {
      framework: "next",
      bundler: "webpack",
    },
  },
});
```

### Key Decisions

- **Test Discovery**: Files matching `__tests__/e2e/**/*.cy.ts`
- **Video/Screenshots**: Enabled for debugging failed tests in CI
- **Viewport**: Standard desktop size (1280x720) for consistency
- **App Must Be Running**: Tests require `pnpm dev` or CI start server before running
- **Headless Default**: CI runs with `--headless`; devs use interactive mode

### Alternatives Considered

| Alternative                    | Why Not Chosen                                               |
| ------------------------------ | ------------------------------------------------------------ |
| Playwright                     | Good choice but Cypress chosen per spec requirement          |
| Puppeteer                      | Lower-level, less dev-friendly than Cypress                  |
| Component Testing (Cypress CT) | Secondary; E2E tests vs component tests is separate decision |

---

## 3. npm Scripts Design

### Decision

Four primary test scripts covering unit, E2E, combined, and coverage workflows.

### Scripts

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "cypress run",
    "test:e2e:open": "cypress open",
    "test:coverage": "vitest run --coverage",
    "test:all": "pnpm test && pnpm test:e2e",
    "test:ci": "pnpm test:coverage && pnpm test:e2e"
  }
}
```

### Rationale

- **`test`**: Default, fast unit test run (CI mode)
- **`test:watch`**: Development mode, immediate feedback
- **`test:e2e`**: Headless E2E run (requires app running)
- **`test:e2e:open`**: Interactive Cypress UI for debugging
- **`test:coverage`**: Generate coverage report
- **`test:all`**: Combined workflow (local)
- **`test:ci`**: CI/CD workflow with coverage + E2E

### Assumptions

- CI/CD will call `pnpm test:ci`
- Developers call `pnpm test:watch` during active development
- E2E tests require manual app startup (`pnpm dev`) before running
- Coverage enforcement at 80% threshold (Vitest config)

---

## 4. Test Data & Fixtures

### Decision

Defer detailed test data strategy to individual test files. Establish patterns in quickstart examples.

### Approach

- **Unit Tests**: Mock external dependencies (API, DB) using libraries (MSW, Jest mocks)
- **E2E Tests**: Use real app state; consider factories or seeding for complex scenarios
- **Fixtures**: Store reusable test data in `__tests__/fixtures/` (example: user objects, API responses)

### Example Pattern

```typescript
// __tests__/fixtures/users.ts
export const mockUsers = [
  { id: 1, name: "Alice", email: "alice@example.com" },
  { id: 2, name: "Bob", email: "bob@example.com" },
];

// __tests__/unit/components/UserList.test.tsx
import { mockUsers } from "../fixtures/users";
describe("UserList", () => {
  it("renders user list", () => {
    // use mockUsers
  });
});
```

---

## 5. CI/CD Integration Assumptions

### What's Out of Scope (This Feature)

- Actual CI/CD pipeline setup (GitHub Actions, etc.)
- Database setup for E2E tests
- API mocking infrastructure (MSW setup)
- Test reporting/dashboards

### What's In Scope

- npm scripts that CI can invoke
- Headless mode support
- Coverage report generation
- Exit codes for pass/fail

---

## Summary: Implementation Ready

| Aspect                     | Decision                           | Confidence |
| -------------------------- | ---------------------------------- | ---------- |
| Vitest + jsdom             | ✓ Confirmed best practice          | High       |
| React Testing Library v14+ | ✓ Current standard                 | High       |
| Cypress E2E v13+           | ✓ Meets requirements               | High       |
| Test discovery pattern     | ✓ `__tests__/**/`                  | High       |
| npm scripts                | ✓ Four primary scripts             | Medium     |
| Coverage threshold 80%     | ✓ Enforced in CI                   | High       |
| Test data strategy         | ✓ Deferred; patterns in quickstart | Medium     |

**Status**: Ready for Phase 1 design and contract definition.
