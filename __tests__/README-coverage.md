# Coverage Tracking Guide

Monitor code coverage and ensure quality standards are met.

## Quick Start

```bash
# Generate coverage report
pnpm test:coverage

# Open HTML report
open coverage/index.html
```

## What is Code Coverage?

Coverage measures what percentage of your code is executed by tests:

- **Statements**: Individual code statements executed
- **Branches**: Conditional branches (if/else, switches) taken
- **Functions**: Functions called
- **Lines**: Lines of code executed

## Coverage Metrics Explained

### Example Code

```typescript
function greet(name: string, isMorning: boolean): string {
  if (isMorning) {
    return `Good morning, ${name}`  // Line 3
  } else {
    return `Hello, ${name}`          // Line 5
  }
}
```

### Coverage Breakdown

If you write a test that only tests the morning greeting:

```typescript
it('greets in the morning', () => {
  expect(greet('Alice', true)).toBe('Good morning, Alice')
})
```

**Coverage Report**:

- **Lines**: 66% (2/3 lines executed: 3, skipped 5)
- **Branches**: 50% (1/2 branches: if taken, else not taken)
- **Functions**: 100% (1/1 functions: `greet` was called)
- **Statements**: 66% (same as lines)

To reach 100%, add another test:

```typescript
it('greets in the evening', () => {
  expect(greet('Bob', false)).toBe('Hello, Bob')
})
```

Now **all branches are covered** and coverage reaches 100%.

## Default Threshold: 80%

Blog project requires **≥80%** coverage across all metrics.

If any metric drops below 80%, `pnpm test:coverage` **fails the build**:

```bash
$ pnpm test:coverage

✗ Coverage below threshold:
   Statements: 75% (required: 80%) ✗
```

### Why 80%?

- **Realistic**: 100% coverage is often unattainable and unnecessary
- **Incentivizes quality**: Tests most critical code paths
- **Catches regressions**: Missing tests reveal untested code
- **Prevents false confidence**: Not all tests are equal (see next section)

## Coverage Doesn't Equal Quality

### High coverage ≠ High quality tests

```typescript
// EXAMPLE: High coverage, low-quality test

function add(a, b) {
  return a + b
}

it('adds numbers', () => {
  add(2, 3)    // ✓ Covered, but no assertion!
})
```

This test achieves 100% coverage of `add()` but doesn't verify the result. Better test:

```typescript
it('adds numbers', () => {
  expect(add(2, 3)).toBe(5)  // ✓ Actually validates behavior
})
```

**Focus on**:

- Testing critical user paths
- Testing error cases
- Testing edge cases
- Using meaningful assertions

## Reading the Coverage Report

### HTML Report

```bash
pnpm test:coverage
open coverage/index.html
```

The HTML report shows:

- **Green**: Well-covered files (>80%)
- **Yellow**: Moderately covered (50-80%)
- **Red**: Poorly covered (<50%)

Click a file to see uncovered lines highlighted in red.

### Console Report

```text
----------|---------|----------|---------|---------|-------------------
File      | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
----------|---------|----------|---------|---------|-------------------
Logo.tsx  | 85.7    | 75.0     | 100     | 85.7    | 15,22
----------|---------|----------|---------|---------|-------------------
```

**Uncovered Lines** column shows which lines aren't executed by tests.

## Coverage Targets by Component Type

**Recommended targets** (adjust for your project):

| Component Type | Target |
|---|---|
| Critical business logic | 100% |
| Public utilities | 90% |
| React components | 80% |
| UI-only components | 60% |
| Third-party integrations | 50% |

## Common Coverage Gaps

### Gap 1: Error Handling

```typescript
// MISSING: Error case test
function parseJson(str: string) {
  try {
    return JSON.parse(str)
  } catch (e) {
    console.error('Parse failed')  // ← Not covered
    return null
  }
}

// ADD: Test error path
it('returns null on invalid JSON', () => {
  expect(parseJson('invalid')).toBeNull()
})
```

### Gap 2: Conditional Branches

```typescript
// MISSING: Both branches not tested
function discount(price: number, isVIP: boolean) {
  if (isVIP) {
    return price * 0.9  // ← Test missing
  }
  return price
}

// ADD: Test VIP branch
it('applies discount to VIP', () => {
  expect(discount(100, true)).toBe(90)
})
```

### Gap 3: All Component Props

```typescript
// React component
function Button({ label, onClick, disabled }) {
  return <button onClick={onClick} disabled={disabled}>{label}</button>
}

// Tests might only cover one scenario:
it('renders label', () => {
  render(<Button label="Click" />)
})

// ADD: Test disabled and click
it('shows disabled state', () => {
  render(<Button disabled />)
  expect(screen.getByRole('button')).toBeDisabled()
})

it('calls onClick', async () => {
  const onClick = vi.fn()
  const user = userEvent.setup()
  render(<Button onClick={onClick} label="Click" />)
  await user.click(screen.getByRole('button'))
  expect(onClick).toHaveBeenCalled()
})
```

## Improving Coverage

### 1. Identify gaps

```bash
pnpm test:coverage
open coverage/index.html

# Look for red lines (uncovered code)
```

### 2. Write tests for gaps

```typescript
// Example: Test the missing branch
it('handles undefined case', () => {
  // Test the path not covered yet
})
```

### 3. Verify improvement

```bash
pnpm test:coverage

# Check that coverage increased
```

## Coverage in CI/CD

CI/CD automatically runs `pnpm test:ci`, which includes:

```bash
pnpm test:coverage && pnpm test:e2e
```

**Build fails if**:

- Coverage < 80%
- Any test fails

Push your changes only when:

- `pnpm test:coverage` shows ≥80%
- `pnpm test:e2e` passes
- All tests pass locally

## Quick Reference

| Command | Purpose |
|---|---|
| `pnpm test` | Run unit tests once |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm test:coverage` | Generate coverage report |
| `open coverage/index.html` | View coverage in browser |

## Tips

- **Test behavior, not lines**: Focus on what matters, not hitting a number
- **Start with critical code**: Test user-facing features first
- **Use fixtures**: Reuse test data to write tests faster
- **Refactor often**: Small functions are easier to test
- **Mock external dependencies**: Focus on testing your code, not libraries

## See Also

- [Unit Testing Guide](./README-unit.md) — How to write unit tests
- [Vitest Docs](https://vitest.dev/guide/coverage.html) — Coverage configuration
- [Testing Library Docs](https://testing-library.com/) — Component testing patterns
