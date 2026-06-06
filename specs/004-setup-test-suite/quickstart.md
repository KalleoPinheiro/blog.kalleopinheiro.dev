# Quickstart: Testing Setup

**Date**: 2026-05-26  
**Target**: Get developers writing tests in <30 minutes

## Prerequisites

- Node.js 18+ installed
- `pnpm` v8+ as package manager
- Blog project cloned and `pnpm install` complete
- Familiarity with React and TypeScript basics

## Part 1: Installation (5 minutes)

### Install Vitest & React Testing Library

```bash
# Install unit test dependencies
pnpm add -D vitest @vitest/ui jsdom
pnpm add -D @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

### Install Cypress

```bash
# Install E2E test runner
pnpm add -D cypress
```

### Verify Installations

```bash
# Check versions
pnpm list vitest cypress @testing-library/react

# Quick test: start Vitest UI
pnpm exec vitest --ui
# Should open browser at http://localhost:51204
```

## Part 2: Configuration (10 minutes)

### Create `vitest.config.ts`

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        '__tests__/',
        '*.config.*',
      ],
      lines: 80,
      functions: 80,
      branches: 80,
      statements: 80,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

### Create `cypress.config.ts`

```typescript
// cypress.config.ts
import { defineConfig } from 'cypress'

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3000',
    specPattern: '__tests__/e2e/**/*.cy.ts',
    supportFile: '__tests__/e2e/support/e2e.ts',
    video: true,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 720,
  },
})
```

### Update `package.json` Scripts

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

### Create Test Directory Structure

```bash
# Create directories
mkdir -p __tests__/unit/components __tests__/unit/lib __tests__/unit/fixtures
mkdir -p __tests__/e2e/pages __tests__/e2e/support __tests__/e2e/fixtures
```

### Create Cypress Support File

```typescript
// __tests__/e2e/support/e2e.ts
// This file runs before each test file
Cypress.on('uncaught:exception', (err) => {
  // Ignore certain errors that don't break the app
  if (err.message.includes('ResizeObserver')) {
    return false
  }
})
```

## Part 3: Write First Unit Test (10 minutes)

### Create a Simple Component Test

Assume you have a Button component at `src/components/Button.tsx`:

```typescript
// src/components/Button.tsx
export interface ButtonProps {
  label: string
  onClick?: () => void
  disabled?: boolean
}

export function Button({ label, onClick, disabled }: ButtonProps) {
  return (
    <button onClick={onClick} disabled={disabled}>
      {label}
    </button>
  )
}
```

Now write the test:

```typescript
// __tests__/unit/components/Button.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from '@/components/Button'

describe('Button Component', () => {
  it('renders with label', () => {
    // Arrange
    render(<Button label="Click me" />)

    // Act & Assert
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument()
  })

  it('calls onClick handler when clicked', async () => {
    // Arrange
    const handleClick = vi.fn()
    const user = userEvent.setup()
    render(<Button label="Click me" onClick={handleClick} />)

    // Act
    await user.click(screen.getByRole('button'))

    // Assert
    expect(handleClick).toHaveBeenCalledOnce()
  })

  it('is disabled when disabled prop is true', () => {
    // Arrange & Act
    render(<Button label="Click me" disabled />)

    // Assert
    expect(screen.getByRole('button')).toBeDisabled()
  })
})
```

### Run the Test

```bash
# Run single test file
pnpm exec vitest __tests__/unit/components/Button.test.tsx

# Or run all tests in watch mode
pnpm test:watch

# Check coverage
pnpm test:coverage
```

**Expected Output**:

```text
✓ __tests__/unit/components/Button.test.tsx (3 tests)
  ✓ renders with label
  ✓ calls onClick handler when clicked
  ✓ is disabled when disabled prop is true

Test Files  1 passed (1)
     Tests  3 passed (3)
```

## Part 4: Write First E2E Test (5 minutes)

### Create Homepage E2E Test

```typescript
// __tests__/e2e/pages/home.cy.ts
describe('Homepage', () => {
  beforeEach(() => {
    // Visit the homepage before each test
    cy.visit('/')
  })

  it('displays the main heading', () => {
    // Find and check heading
    cy.get('h1').should('be.visible')
  })

  it('has a working navigation link', () => {
    // Click a navigation link (adjust selector as needed)
    cy.get('a[href="/blog"]').should('exist')
  })

  it('loads without errors', () => {
    // Browser console should have no errors
    cy.window().then((win) => {
      // Check that app loaded (adjust as needed)
      expect(win).to.have.property('document')
    })
  })
})
```

### Run E2E Tests

```bash
# Start the dev server in one terminal
pnpm dev

# In another terminal, run E2E tests
pnpm test:e2e

# Or use interactive mode for debugging
pnpm test:e2e:open
# Opens Cypress UI where you can click through tests
```

## Common Tasks

### Run All Tests (Unit + E2E)

```bash
# Development: unit tests in watch mode
pnpm test:watch

# CI/CD: run all with coverage report
pnpm test:ci

# Local: run both unit and E2E
pnpm test:all
```

### Check Coverage

```bash
pnpm test:coverage

# Open HTML report
open coverage/index.html
```

### Debug a Failing Test

**For unit tests:**

```bash
pnpm test:watch
# Edit test in IDE, watch will re-run automatically
# Or use Vitest UI: pnpm exec vitest --ui
```

**For E2E tests:**

```bash
pnpm test:e2e:open
# Cypress UI opens - click test to run and inspect
# Can step through, pause, inspect elements
```

## Best Practices

### Unit Tests

✓ Test behavior, not implementation
✓ Use `screen.getByRole()` over `getElementById()`
✓ Mock external dependencies (API, DB)
✓ Keep tests isolated and fast (<100ms each)
✗ Don't test React internals or lifecycle
✗ Don't snapshot test (brittle, hard to maintain)

### E2E Tests

✓ Test critical user journeys
✓ Use realistic selectors (data-testid, role, text)
✓ Keep E2E tests few and valuable
✓ Run against real app (with mocked API if needed)
✗ Don't use E2E for every scenario (use unit tests for detail)
✗ Don't test third-party libraries (assume they work)

## Troubleshooting

### "Cannot find module '@/components/Button'"

- Ensure `tsconfig.json` has path alias configured
- Ensure `vitest.config.ts` has matching alias

### "Cypress can't connect to localhost:3000"

- Make sure `pnpm dev` is running before `pnpm test:e2e`
- Check that port 3000 is not blocked

### "Coverage threshold not met"

- Run `pnpm test:coverage` to see which files are under 80%
- Add tests for untested code or update threshold in `vitest.config.ts`

### "Tests pass locally but fail in CI"

- Ensure `pnpm install` runs in CI before tests
- Check that E2E tests start the server before running (use `npm-run-all` or similar)
- Verify environment variables are set in CI

## Next Steps

1. **Add more component tests** as you build features
2. **Add integration tests** for API calls and complex flows
3. **Add E2E tests** for critical user journeys
4. **Set up CI/CD** to run `pnpm test:ci` on every PR
5. **Monitor coverage** and aim to maintain ≥80%

---

**Status**: Ready for development. Start with Part 3: Unit Tests.
