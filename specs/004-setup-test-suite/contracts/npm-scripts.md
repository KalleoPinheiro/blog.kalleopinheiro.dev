# Contract: npm Test Scripts

**Purpose**: Define the contract for test-related npm scripts in `package.json`.

**Location**: `package.json` → `scripts` object

## Scripts Contract

### Required Scripts

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "cypress run",
    "test:e2e:open": "cypress open",
    "test:coverage": "vitest run --coverage"
  }
}
```

### Optional Scripts

```json
{
  "scripts": {
    "test:all": "pnpm test && pnpm test:e2e",
    "test:ci": "pnpm test:coverage && pnpm test:e2e"
  }
}
```

## Script Behavior Contract

| Script               | Command                               | Mode        | Output                      | Exit Code                    |
| -------------------- | ------------------------------------- | ----------- | --------------------------- | ---------------------------- |
| `pnpm test`          | `vitest run`                          | Headless    | Pass/fail summary           | 0=pass, 1=fail               |
| `pnpm test:watch`    | `vitest`                              | Interactive | Watch mode, rerun on change | -                            |
| `pnpm test:e2e`      | `cypress run`                         | Headless    | Pass/fail summary, videos   | 0=pass, 1=fail               |
| `pnpm test:e2e:open` | `cypress open`                        | Interactive | Cypress UI dashboard        | -                            |
| `pnpm test:coverage` | `vitest run --coverage`               | Headless    | Coverage report + summary   | 0=pass (≥80%), 1=fail (<80%) |
| `pnpm test:all`      | `pnpm test && pnpm test:e2e`          | Sequential  | Both results                | 0=both pass, 1=any fail      |
| `pnpm test:ci`       | `pnpm test:coverage && pnpm test:e2e` | Sequential  | Coverage + E2E results      | 0=both pass, 1=any fail      |

## Development Workflow

### Local Unit Test Development

```bash
# Start in watch mode
pnpm test:watch

# Leave running; edit tests/code in editor
# Tests automatically re-run on file change
# Exit with Ctrl+C
```

### Local E2E Test Development

```bash
# Terminal 1: Start dev server
pnpm dev

# Terminal 2: Open Cypress UI
pnpm test:e2e:open

# Click test in Cypress UI to run interactively
# Can inspect elements, pause, step through
```

### Coverage Check

```bash
# Generate coverage report
pnpm test:coverage

# Opens HTML report
open coverage/index.html
```

### CI/CD Workflow

```bash
# Full test suite (unit + E2E coverage)
pnpm test:ci

# Equivalent to:
pnpm test:coverage    # Unit tests + coverage (fail if <80%)
pnpm test:e2e         # E2E tests (headless)
```

## Script Prerequisites

### For `pnpm test` and `pnpm test:watch`

**Prerequisites**: None (runs in Node)

### For `pnpm test:coverage`

**Prerequisites**: None (runs in Node)

**Side Effect**: Generates `coverage/` directory with reports

### For `pnpm test:e2e`

**Prerequisites**: Dev server running on localhost:3000

```bash
# Before running E2E tests, ensure:
pnpm dev   # Terminal 1
pnpm test:e2e  # Terminal 2
```

### For `pnpm test:e2e:open`

**Prerequisites**: Dev server running on localhost:3000

```bash
# Before running E2E tests, ensure:
pnpm dev   # Terminal 1
pnpm test:e2e:open  # Terminal 2
```

## Output Specification

### `pnpm test` Output

```text
✓ __tests__/unit/components/Button.test.tsx (3 tests)
  ✓ renders with label
  ✓ calls onClick handler when clicked
  ✓ is disabled when disabled prop is true

Test Files  1 passed (1)
     Tests  3 passed (3)
   Start at  12:34:56
   Duration  456ms
```

### `pnpm test:coverage` Output

```text
✓ Tests:  3 passed
✓ Coverage:
   Lines    : 92.3%  ✓
   Functions: 88.5%  ✓
   Branches : 85.2%  ✓
   Statements: 90.1% ✓
```

If any threshold is below 80%:

```text
✗ Coverage below threshold:
   Lines: 75% (required: 80%) ✗
```

### `pnpm test:e2e` Output (Headless)

```text
Running:  1 file successfully

✓ __tests__/e2e/pages/home.cy.ts (2 specs)
  ✓ displays the main heading
  ✓ has a working navigation link

Duration: 12s
Videos recorded:
  - cypress/videos/__tests__/e2e/pages/home.cy.ts.mp4
```

### `pnpm test:e2e:open` Output

Cypress Test Runner opens in browser with interactive UI (no console output)

## Exit Code Contract

**Success (Exit 0)**:

- All unit tests pass
- All E2E tests pass
- Coverage ≥ 80% (for `test:coverage`)

**Failure (Exit 1)**:

- Any unit test fails
- Any E2E test fails
- Coverage < 80% (for `test:coverage`)

**CI Interpretation**:

- Exit 0: PR can merge
- Exit 1: PR blocked, developer must fix

## Concurrency Contract

**Allowed**: `pnpm test:watch` can run alongside `pnpm dev`

**Not Allowed**: Multiple E2E test runs (they conflict on localhost:3000)

**Recommendation**:

```bash
# Terminal 1
pnpm dev

# Terminal 2
pnpm test:watch   # OK

# Terminal 3
pnpm test:e2e     # WAIT for Terminal 2 to finish (or use separate CI step)
```

---

**Status**: Production-ready. Scripts are locked to ensure consistency across environments.
