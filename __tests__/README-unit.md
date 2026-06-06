# Unit Testing Guide

Write fast, isolated tests for React components and utility functions using Vitest and React Testing Library.

## Quick Start

```bash
# Run tests once
pnpm test

# Run tests in watch mode (recommended during development)
pnpm test:watch

# Check coverage
pnpm test:coverage
```

## Writing a Unit Test

### Example: Testing a Component

```typescript
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MyComponent } from '@/components/MyComponent'

describe('MyComponent', () => {
  it('renders with label', () => {
    // Arrange: Set up the component
    render(<MyComponent label="Click me" />)

    // Act: User interacts (usually implicit in assertions)
    // Assert: Check expected outcome
    expect(screen.getByText('Click me')).toBeInTheDocument()
  })

  it('calls onClick handler when clicked', async () => {
    // Arrange
    const handleClick = vi.fn()
    const user = userEvent.setup()
    render(<MyComponent onClick={handleClick} label="Click" />)

    // Act
    await user.click(screen.getByRole('button'))

    // Assert
    expect(handleClick).toHaveBeenCalled()
  })
})
```

## File Naming & Organization

**Convention**: Place tests next to source files in `__tests__/unit/`

```text
src/components/Button.tsx       → __tests__/unit/components/Button.test.tsx
src/lib/utils.ts                → __tests__/unit/lib/utils.test.ts
src/hooks/useAuth.ts            → __tests__/unit/hooks/useAuth.test.ts
```

**File patterns** that Vitest discovers:

- `**/*.test.ts`
- `**/*.test.tsx`
- `**/*.spec.ts`
- `**/*.spec.tsx`

## AAA Pattern: Arrange, Act, Assert

Every test follows three phases:

```typescript
it('does something', () => {
  // 1. Arrange: Set up initial state, mocks, props
  const handleClick = vi.fn()
  render(<Button onClick={handleClick} label="Click" />)

  // 2. Act: Perform the action (user interaction)
  const button = screen.getByRole('button')
  button.click()

  // 3. Assert: Verify the outcome
  expect(handleClick).toHaveBeenCalled()
})
```

## Best Practices

### ✓ DO

- **Test behavior, not implementation**: Test what users see and do, not internal details
- **Use semantic queries**: `getByRole()`, `getByLabelText()`, `getByText()`
- **Mock external dependencies**: API calls, database, third-party libraries
- **Isolate tests**: Each test should be independent and repeatable
- **Keep tests focused**: One assertion per test (or tightly related assertions)
- **Use fixtures**: Store reusable test data in `__tests__/unit/fixtures/`

```typescript
// ✓ GOOD: Tests behavior
it('submits form with user input', async () => {
  const user = userEvent.setup()
  render(<LoginForm />)

  await user.type(screen.getByLabelText(/email/i), 'test@example.com')
  await user.click(screen.getByRole('button', { name: /login/i }))

  expect(screen.getByText(/welcome/i)).toBeInTheDocument()
})
```

### ✗ DON'T

- **Test React internals**: Don't test component state, hooks, or lifecycle
- **Test library implementation**: Assume React Testing Library works correctly
- **Use snapshot tests**: They break frequently and are hard to maintain
- **Test third-party libraries**: Trust that libraries have their own tests
- **Use `querySelector` or `getElementById`**: Use RTL queries instead

```typescript
// ✗ BAD: Tests implementation
it('sets state correctly', () => {
  const { result } = renderHook(() => useState('initial'))
  // ... testing internal state, not behavior
})

// ✗ BAD: Snapshot test
it('renders correctly', () => {
  const { container } = render(<Component />)
  expect(container).toMatchSnapshot()
})
```

## Common Testing Scenarios

### Testing User Interactions

```typescript
it('toggles on button click', async () => {
  const user = userEvent.setup()
  render(<Toggle defaultChecked={false} />)

  const button = screen.getByRole('button')
  expect(button).toHaveAttribute('aria-pressed', 'false')

  await user.click(button)
  expect(button).toHaveAttribute('aria-pressed', 'true')
})
```

### Testing Form Submission

```typescript
it('submits form data', async () => {
  const handleSubmit = vi.fn()
  const user = userEvent.setup()
  render(<SignupForm onSubmit={handleSubmit} />)

  await user.type(screen.getByLabelText(/name/i), 'John')
  await user.type(screen.getByLabelText(/email/i), 'john@example.com')
  await user.click(screen.getByRole('button', { name: /sign up/i }))

  expect(handleSubmit).toHaveBeenCalledWith({
    name: 'John',
    email: 'john@example.com',
  })
})
```

### Mocking API Calls

```typescript
import { vi } from 'vitest'

it('loads and displays user data', async () => {
  // Mock fetch
  global.fetch = vi.fn(() =>
    Promise.resolve({
      json: () => Promise.resolve({ id: 1, name: 'Alice' }),
    })
  )

  render(<UserProfile userId="1" />)
  await screen.findByText('Alice')

  expect(global.fetch).toHaveBeenCalledWith('/api/users/1')
})
```

### Testing Error States

```typescript
it('displays error message on failure', async () => {
  const user = userEvent.setup()
  global.fetch = vi.fn(() => Promise.reject(new Error('Network error')))

  render(<DataLoader />)
  await user.click(screen.getByRole('button', { name: /load/i }))

  await screen.findByText(/network error/i)
})
```

## Debugging Tests

### Run Test in Watch Mode

```bash
pnpm test:watch

# Tests re-run automatically when you edit
# Press 'a' to run all tests
# Press 'q' to quit
```

### Print Debug Information

```typescript
import { render, screen } from '@testing-library/react'

it('finds elements', () => {
  const { debug } = render(<Component />)

  // Print DOM to console
  debug()

  // Or print specific element
  debug(screen.getByRole('button'))
})
```

### Inspect Elements

```typescript
it('has correct structure', () => {
  render(<Component />)

  const button = screen.getByRole('button')
  console.log(button.outerHTML) // See actual HTML
})
```

## Coverage Requirements

Default threshold: **80%** across all metrics

```bash
pnpm test:coverage
```

Coverage report shows:

- **Lines**: Percentage of code lines executed
- **Functions**: Percentage of functions called
- **Branches**: Percentage of conditional branches taken
- **Statements**: Percentage of statements executed

If coverage is below 80%, add tests for uncovered code.

## Links & Resources

- [React Testing Library Docs](https://testing-library.com/docs/react-testing-library/intro/)
- [Vitest Docs](https://vitest.dev/)
- [Testing Library Queries](https://testing-library.com/docs/queries/about)
- [Jest DOM Matchers](https://github.com/testing-library/jest-dom)

## Need Help?

- Check test output for specific error messages
- Run `pnpm test:watch` and modify tests incrementally
- Use `debug()` to inspect rendered HTML
- Search [Testing Library docs](https://testing-library.com/) for patterns
