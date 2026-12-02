# Contract: vitest.config.ts

**Purpose**: Define the Vitest configuration contract for unit testing.

**File Path**: `vitest.config.ts` (project root)

## Configuration Schema

```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom", // Required: jsdom for React
    globals: true, // Required: enable global test functions
    setupFiles: [], // Optional: shared test setup files
    coverage: {
      provider: "v8", // Required: v8 coverage provider
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "dist/",
        "__tests__/",
        "*.config.*",
        "coverage/",
      ],
      lines: 80, // Required: minimum line coverage
      functions: 80, // Required: minimum function coverage
      branches: 80, // Required: minimum branch coverage
      statements: 80, // Required: minimum statement coverage
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
```

## Contract Requirements

### Required Fields

| Field                      | Type    | Default | Constraint                                      |
| -------------------------- | ------- | ------- | ----------------------------------------------- |
| `test.environment`         | 'jsdom' | -       | **MUST** be 'jsdom' for React component testing |
| `test.globals`             | boolean | true    | **MUST** be true (no per-file imports)          |
| `test.coverage.provider`   | 'v8'    | -       | **MUST** be 'v8' (faster)                       |
| `test.coverage.lines`      | number  | 80      | **MUST** be ≥ 80 (fail build if below)          |
| `test.coverage.functions`  | number  | 80      | **MUST** be ≥ 80                                |
| `test.coverage.branches`   | number  | 80      | **MUST** be ≥ 80                                |
| `test.coverage.statements` | number  | 80      | **MUST** be ≥ 80                                |

### Optional Fields

| Field             | Type     | Purpose                                      |
| ----------------- | -------- | -------------------------------------------- |
| `test.setupFiles` | string[] | Files to run before all tests (global setup) |
| `test.include`    | string[] | Files to include in test discovery           |
| `test.exclude`    | string[] | Files to exclude from discovery              |

### Path Alias Contract

**MUST** define `@` alias pointing to `./src`:

```typescript
resolve: {
  alias: {
    '@': path.resolve(__dirname, './src'),
  },
}
```

This allows tests to import: `import { Button } from '@/components/Button'`

## Test Discovery Contract

**Files matching** `**/*.test.ts` or `**/*.test.tsx` **are discovered and executed**.

**Location**: Any directory in project, but convention is `__tests__/unit/`

**Example**:

- ✓ `__tests__/unit/components/Button.test.tsx`
- ✓ `src/utils/helpers.test.ts`
- ✗ `__tests__/e2e/pages/home.cy.ts` (E2E, not unit)

## Coverage Report Contract

**Coverage reports** are generated to `coverage/` directory in three formats:

1. **text**: Console output (for CI logs)
2. **json**: Machine-readable (`coverage/coverage-final.json`)
3. **html**: Human-readable report (`coverage/index.html`)

**Coverage Failure Threshold**: Build fails if any metric < 80%

```bash
# Example CI command
pnpm exec vitest run --coverage
# Exits with code 1 if coverage < 80%
```

## Plugin Contract

**MUST** include React plugin for JSX support:

```typescript
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // ...
});
```

---

**Status**: Production-ready. Update if coverage thresholds or discovery patterns change.
