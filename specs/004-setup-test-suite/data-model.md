# Data Model: Testing Framework Setup

**Date**: 2026-05-26  
**Purpose**: Define test file structures, configuration schemas, and npm script contracts

## Test File Organization

### Unit Tests (`__tests__/unit/`)

**Structure**: Mirror source structure for easy navigation.

```text
__tests__/unit/
├── components/          # React component tests
│   ├── Button.test.tsx
│   ├── Header.test.tsx
│   └── Form.test.tsx
├── lib/                 # Utility function tests
│   ├── utils.test.ts
│   ├── api.test.ts
│   └── helpers.test.ts
├── hooks/               # Custom React hook tests
│   ├── useAuth.test.ts
│   └── useFetch.test.ts
└── fixtures/            # Shared test data
    ├── users.ts
    ├── posts.ts
    └── api-responses.ts
```

**File Naming Convention**:

- Source: `src/components/Button.tsx` → Test: `__tests__/unit/components/Button.test.tsx`
- Pattern: `{source-name}.test.ts{x}`

**Test File Schema**:

```typescript
// __tests__/unit/components/Button.test.tsx
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "@/components/Button";

describe("Button", () => {
  beforeEach(() => {
    // Setup (clear mocks, reset state)
  });

  afterEach(() => {
    // Cleanup
  });

  it("renders with label", () => {
    // AAA pattern: Arrange, Act, Assert
  });

  it("calls onClick handler", () => {
    // Test interaction
  });
});
```

### E2E Tests (`__tests__/e2e/`)

**Structure**: Organize by user flows or pages.

```text
__tests__/e2e/
├── pages/               # Single-page tests
│   ├── home.cy.ts      # Homepage tests
│   ├── about.cy.ts     # About page tests
│   └── blog.cy.ts      # Blog listing/post tests
├── flows/               # Multi-step user journeys
│   ├── user-signup.cy.ts
│   ├── create-post.cy.ts
│   └── navigate-site.cy.ts
├── support/
│   ├── commands.ts      # Custom Cypress commands
│   └── e2e.ts          # Global setup
└── fixtures/
    ├── test-data.json   # Static test data
    └── users.json       # Mock users
```

**File Naming Convention**:

- Pattern: `{page-or-flow-name}.cy.ts`

**Test File Schema**:

```typescript
// __tests__/e2e/pages/home.cy.ts
describe("Homepage", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("displays welcome message", () => {
    cy.get("h1").should("contain", "Welcome");
  });

  it("navigates to blog on link click", () => {
    cy.get('a[href="/blog"]').click();
    cy.url().should("include", "/blog");
  });
});
```

## Configuration Schemas

### vitest.config.ts Schema

| Field                      | Type               | Default | Purpose                                             |
| -------------------------- | ------------------ | ------- | --------------------------------------------------- |
| `test.environment`         | string             | 'jsdom' | DOM simulation environment                          |
| `test.globals`             | boolean            | true    | Enable global test functions (describe, it, expect) |
| `test.setupFiles`          | string[]           | []      | Files to run before tests (shared setup)            |
| `test.coverage.provider`   | 'v8' \| 'istanbul' | 'v8'    | Coverage measurement tool                           |
| `test.coverage.lines`      | number             | 80      | Coverage threshold for lines                        |
| `test.coverage.functions`  | number             | 80      | Coverage threshold for functions                    |
| `test.coverage.branches`   | number             | 80      | Coverage threshold for branches                     |
| `test.coverage.statements` | number             | 80      | Coverage threshold for statements                   |

### cypress.config.ts Schema

| Field                        | Type    | Default                    | Purpose                     |
| ---------------------------- | ------- | -------------------------- | --------------------------- |
| `e2e.baseUrl`                | string  | '<http://localhost:3000>'  | Base URL for E2E tests      |
| `e2e.specPattern`            | string  | `__tests__/e2e/**/*.cy.ts` | Test file discovery pattern |
| `e2e.video`                  | boolean | true                       | Record video on test run    |
| `e2e.screenshotOnRunFailure` | boolean | true                       | Save screenshot on failure  |
| `e2e.viewportWidth`          | number  | 1280                       | Browser viewport width      |
| `e2e.viewportHeight`         | number  | 720                        | Browser viewport height     |

### package.json Test Scripts Schema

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

## Dependencies

### Package Versions

| Package                     | Version | Scope  | Purpose                           |
| --------------------------- | ------- | ------ | --------------------------------- |
| vitest                      | ^1.0.0  | devDep | Test runner                       |
| @vitest/ui                  | ^1.0.0  | devDep | Optional: test UI dashboard       |
| @testing-library/react      | ^14.0.0 | devDep | React component testing           |
| @testing-library/jest-dom   | ^6.0.0  | devDep | Custom Jest matchers for RTL      |
| @testing-library/user-event | ^14.0.0 | devDep | User interaction simulation       |
| cypress                     | ^13.0.0 | devDep | E2E test runner                   |
| jsdom                       | ^24.0.0 | devDep | DOM implementation for unit tests |
| @types/node                 | Latest  | devDep | TypeScript support for Node       |

## Related Artifacts

- **Quickstart**: Installation and first test walkthrough
- **Contracts**: Config file schemas and npm script contracts
- **Tasks**: Implementation steps for each component

---

**Status**: Phase 1 Design complete. Ready for contract definition and quickstart.
