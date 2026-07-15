# Testing Documentation

Complete guide to testing in the blog project.

## Quick Start

```bash
# Development: watch mode
pnpm test:watch

# Run all tests once
pnpm test

# Check coverage
pnpm test:coverage

# E2E tests (requires running dev server)
pnpm dev &
pnpm test:e2e:open
```

## Overview

This project uses a three-tier testing approach:

| Type | Tool | Speed | Scope |
|------|------|-------|-------|
| **Unit** | Vitest + React Testing Library | Fast (~10s) | Individual components, functions |
| **Coverage** | Vitest coverage v8 | Medium | Code coverage tracking (80% threshold) |
| **E2E** | Playwright | Slow (~2min) | Complete user flows |

## Test Files Organization

```text
__tests__/
├── unit/                       # Unit tests
│   ├── components/
│   │   └── Logo.example.test.tsx
│   ├── lib/
│   └── fixtures/
│       └── users.ts
├── e2e/                        # E2E tests
│   ├── pages/
│   │   └── home.example.cy.ts
│   ├── flows/
│   ├── support/
│   │   └── e2e.ts
│   └── fixtures/
│       └── test-users.json
├── README-unit.md              # Unit testing guide
├── README-coverage.md          # Coverage tracking guide
├── README-e2e.md              # E2E testing guide
└── TESTING.md                  # This file
```

## Running Tests

### Unit Tests

```bash
# Run once
pnpm test

# Watch mode (auto-rerun on changes)
pnpm test:watch

# Watch specific file
pnpm test -- components/Button.test.tsx

# Watch matching pattern
pnpm test -- lib
```

### Coverage

```bash
# Generate report
pnpm test:coverage

# View HTML report
open coverage/index.html

# Check specific file coverage
pnpm test -- components/Button.test.tsx --coverage
```

### E2E Tests

```bash
# Headless (CI mode)
pnpm test:e2e

# Interactive (dev mode)
pnpm test:e2e:open

# Run specific test file
pnpm test:e2e -- pages/home.cy.ts
```

### All Tests (CI/CD)

```bash
# Complete test suite: unit + coverage + E2E
pnpm test:ci
```

## Writing Tests

### Unit Test Template

Tests use **BDD naming in Portuguese** (`Dado …` / `Deve … quando …`) and the
**AAA** structure. See [Naming convention](#naming-convention-bdd--aaa) below.

```typescript
// __tests__/unit/modules/<feature>/do-thing.test.ts
import { describe, it, expect } from 'vitest'
import { doThing } from '@/modules/feature/do-thing'

describe('Dado o doThing', () => {
  it('Deve retornar o total quando recebe itens válidos', () => {
    // Arrange
    const input = [1, 2, 3]

    // Act
    const total = doThing(input)

    // Assert
    expect(total).toBe(6)
  })
})
```

### E2E Test Template

```typescript
// __tests__/e2e/pages/feature.cy.ts
describe('Feature', () => {
  beforeEach(() => {
    cy.visit('/')
  })

  it('completes user flow', () => {
    cy.get('button').click()
    cy.get('input').type('data')
    cy.get('form').submit()
    cy.get('.success').should('be.visible')
  })
})
```

## Best Practices

### Naming convention (BDD) & AAA

**Mandatory** — mirrors `CLAUDE.md`, and CI / CodeRabbit flag violations. Every
test must use BDD nomenclature in Portuguese plus the AAA structure:

- `describe('Dado [contexto]', …)` — the subject/context under test.
- `it('Deve [comportamento esperado] quando [condição]', …)` — **always** include
  the `quando` clause, even for invariants (state the input/condition that makes
  the behavior hold).
- Body in three commented blocks: `// Arrange`, `// Act`, `// Assert` (combine as
  `// Act + Assert` only when the action *is* the assertion, e.g.
  `expect(() => fn()).toThrow()`).

```diff
- it('rejects invalid id', () => { … })                       // ✗ English, no AAA
- it('Deve rejeitar id inválido', () => { … })                // ✗ missing "quando"
- it('Deve contar as tentativas a partir de since', () => {}) // ✗ no condition
+ it('Deve rejeitar quando o id não é um uuid', () => {       // ✓
+   // Arrange / Act / Assert
+ })
```

For an invariant with no obvious condition, phrase the `quando` around the
input being exercised — e.g. `Deve declarar exatamente A, B e C quando lista as
obrigatórias`.

### Unit Testing

✓ **DO**

- Test behavior from user perspective
- Use semantic queries: `getByRole()`, `getByLabelText()`, `getByText()`
- Mock external dependencies (APIs, DB)
- Keep tests fast and isolated
- Use fixtures for reusable test data

✗ **DON'T**

- Test implementation details or React internals
- Use snapshot tests (brittle)
- Test library features
- Skip error cases
- Create interdependent tests

See [Unit Testing Guide](./README-unit.md) for detailed examples.

### Coverage Tracking

✓ **DO**

- Aim for ≥80% coverage
- Test critical user paths
- Test error handling
- Test edge cases
- View HTML reports to find gaps

✗ **DON'T**

- Chase 100% coverage
- Write tests just to hit a number
- Test library code
- Ignore untested branches
- Ignore uncovered lines

See [Coverage Guide](./README-coverage.md) for detailed examples.

### E2E Testing

✓ **DO**

- Test critical user journeys
- Use semantic selectors
- Wait for elements with `.should()`
- Mock APIs to avoid flakiness
- Keep tests independent

✗ **DON'T**

- Test everything with E2E (use unit tests)
- Use hard delays (`cy.wait(1000)`)
- Test implementation details
- Make brittle selectors
- Create test dependencies

See [E2E Testing Guide](./README-e2e.md) for detailed examples.

## Coverage Requirements

**Default threshold**: 80%

Coverage metrics:

- **Statements**: % of code statements executed
- **Branches**: % of conditional branches taken
- **Functions**: % of functions called
- **Lines**: % of lines executed

```bash
pnpm test:coverage
```

Fails build if any metric < 80%.

## Debugging Tests

### Unit Tests

```bash
# Watch mode with auto-rerun
pnpm test:watch

# Debug in browser (Node inspector)
node --inspect-brk ./node_modules/vitest/vitest.mjs run
```

Then open `chrome://inspect` in Chrome.

### E2E Tests

```bash
# Interactive Playwright UI (recommended)
pnpm test:e2e:open

# Headless with detailed logs
pnpm test:e2e --verbose
```

Failed E2E tests save:

- HTML report: `pnpm exec playwright show-report`
- Traces/screenshots: `test-results/` (on failure)

### Print Debug Info

```typescript
// Unit tests
const { debug } = render(<Component />)
debug() // Prints DOM to console

// E2E tests
cy.get('element').then(el => console.log(el.text()))
```

## CI/CD Integration

Tests run automatically on push/PR:

```bash
pnpm test:ci
  → pnpm test:coverage    # Fails if coverage < 80%
  → pnpm test:e2e         # Requires running server
```

Configure in `.github/workflows/test.yml`

See [CI/CD Setup Guide](../CI-SETUP.md) for GitHub Actions examples.

## Performance

### Test Speed Targets

- **Unit tests**: <10 seconds total
- **Coverage report**: <15 seconds
- **E2E tests**: <1 minute total
- **Full CI/CD**: <3 minutes

If tests are slow:

- Mock expensive operations
- Run tests in parallel
- Profile with `--reporter=verbose`
- Check CI logs for bottlenecks

### Parallel Testing

Unit tests run in parallel by default.

E2E tests are sequential (one test at a time).

## Troubleshooting

### "No test files found"

```bash
# Tests must match pattern: **/*.{test,spec}.{ts,tsx}
# And be in __tests__/ or use naming convention
```

### "Cannot find module '@/components/Button'"

```bash
# Ensure tsconfig.json has path alias
# Ensure vitest.config.ts has matching alias
```

### "toBeInTheDocument() is not a function"

```bash
# Need to import jest-dom matchers
# vitest.config.ts should have setupFiles: ['./vitest.setup.ts']
# vitest.setup.ts should import '@testing-library/jest-dom'
```

### E2E tests fail with "cannot connect to localhost:3000"

```bash
# Dev server must be running
pnpm dev &
pnpm test:e2e
```

### Coverage not meeting threshold

```bash
# View coverage report
pnpm test:coverage
open coverage/index.html

# Find red lines (uncovered)
# Write tests for those lines
```

## Common Commands

| Command | Purpose |
|---|---|
| `pnpm test` | Run unit tests |
| `pnpm test:watch` | Watch mode |
| `pnpm test:coverage` | Coverage report |
| `pnpm test:e2e` | Run E2E tests |
| `pnpm test:e2e:open` | Interactive E2E |
| `pnpm test:all` | Unit + E2E |
| `pnpm test:ci` | Full CI suite |

## Resources

### Documentation

- [Unit Testing Guide](./README-unit.md)
- [Coverage Tracking Guide](./README-coverage.md)
- [E2E Testing Guide](./README-e2e.md)
- [CI/CD Setup Guide](../CI-SETUP.md)

### Tool Documentation

- [Vitest](https://vitest.dev/)
- [React Testing Library](https://testing-library.com/react)
- [Playwright](https://playwright.dev/docs/intro)

### Testing Strategies

- [Testing Library Queries](https://testing-library.com/docs/queries/about)
- [Common Testing Mistakes](https://kentcdodds.com/blog/common-mistakes-with-react-testing-library)
- [Testing Best Practices](https://testingjavascript.com/)

## Example Tests

### Simple Component Test

```typescript
// __tests__/unit/components/Logo.test.tsx
import { render, screen } from '@testing-library/react'
import { Logo } from '@/components/Logo'

it('renders logo', () => {
  render(<Logo />)
  expect(screen.getByText(/blog/i)).toBeInTheDocument()
})
```

### Form Submission Test

```typescript
it('submits form', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  
  render(<Form onSubmit={onSubmit} />)
  await user.type(screen.getByLabelText(/email/i), 'test@example.com')
  await user.click(screen.getByText(/submit/i))
  
  expect(onSubmit).toHaveBeenCalled()
})
```

### E2E Navigation Test

```typescript
describe('Navigation', () => {
  it('navigates between pages', () => {
    cy.visit('/')
    cy.get('a[href="/blog"]').click()
    cy.url().should('include', '/blog')
  })
})
```

## Getting Help

- Check documentation above
- Look at example test files in `__tests__/`
- Run tests in watch/interactive mode
- Use `debug()` or `pnpm test:e2e:open` (Playwright UI)
- Check CI logs for failure details
- Ask team for patterns used in project

---

**Last updated**: 2026-05-26  
**Test Framework**: Vitest 4 + React Testing Library 16 + Playwright
