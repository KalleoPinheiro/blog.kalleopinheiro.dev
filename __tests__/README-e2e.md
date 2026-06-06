# E2E Testing Guide

Test critical user flows end-to-end using Cypress against a running application.

## Quick Start

```bash
# Terminal 1: Start dev server
pnpm dev

# Terminal 2: Open Cypress UI (interactive)
pnpm test:e2e:open

# OR run headless
pnpm test:e2e
```

## What is E2E Testing?

E2E tests verify that complete user journeys work correctly by:

- Launching the real application
- Simulating user interactions (clicks, typing, navigation)
- Asserting on what users see and experience
- Testing integration across components, APIs, database

**Different from unit tests**:

- Unit: Test a single component in isolation
- E2E: Test complete features from user's perspective

## Writing Your First E2E Test

### Example: Testing a Login Flow

```typescript
describe('Login Flow', () => {
  beforeEach(() => {
    // Navigate to login page before each test
    cy.visit('/login')
  })

  it('successfully logs in with valid credentials', () => {
    // Fill form
    cy.get('input[type="email"]').type('user@example.com')
    cy.get('input[type="password"]').type('password123')

    // Submit
    cy.get('button[type="submit"]').click()

    // Verify success
    cy.url().should('include', '/dashboard')
    cy.get('h1').should('contain', 'Dashboard')
  })

  it('shows error on invalid credentials', () => {
    cy.get('input[type="email"]').type('wrong@example.com')
    cy.get('input[type="password"]').type('wrongpassword')
    cy.get('button[type="submit"]').click()

    cy.get('[role="alert"]').should('contain', 'Invalid credentials')
  })
})
```

## File Organization

**Convention**: Organize tests by page or feature

```text
__tests__/e2e/
├── pages/
│   ├── home.cy.ts          # Homepage tests
│   ├── about.cy.ts         # About page tests
│   └── blog.cy.ts          # Blog page tests
├── flows/
│   ├── user-signup.cy.ts   # Multi-step signup flow
│   ├── publish-post.cy.ts  # Publishing workflow
│   └── navigation.cy.ts    # Navigation patterns
├── support/
│   ├── e2e.ts              # Global setup
│   └── commands.ts         # Custom Cypress commands
└── fixtures/
    ├── test-users.json     # Test data
    └── test-posts.json     # Mock data
```

## Key Concepts

### Selectors

Use **semantic selectors** over brittle ones:

```typescript
// ✓ GOOD: Semantic selectors
cy.get('button[type="submit"]')      // By role
cy.get('[role="navigation"]')        // By role
cy.contains('Log in')                // By text
cy.get('input[aria-label="Email"]')  // By label

// ✗ BAD: Implementation selectors
cy.get('.btn-primary-style-v2')      // Changes when CSS updates
cy.get('#app > div > form')          // Fragile structure
cy.get('.MuiButton-root')            // Library internals
```

### Waiting for Elements

Cypress automatically waits, but be explicit when needed:

```typescript
// Wait for element to appear (up to 4 seconds default)
cy.get('.loading-spinner').should('not.exist')

// Wait for element to be visible
cy.get('h1').should('be.visible')

// Wait for text to appear
cy.contains('Success').should('exist')

// Wait for condition
cy.get('input').should('have.value', 'expected value')
```

### Testing User Interactions

```typescript
// Type in input
cy.get('input[type="text"]').type('search term')

// Click elements
cy.get('button').click()

// Submit form
cy.get('form').submit()

// Select dropdown
cy.get('select').select('Option 1')

// Check/uncheck checkbox
cy.get('input[type="checkbox"]').check()
cy.get('input[type="checkbox"]').uncheck()
```

### Assertions

```typescript
// Visibility
cy.get('h1').should('be.visible')

// Text content
cy.get('h1').should('contain', 'Welcome')
cy.get('h1').should('have.text', 'Welcome')

// Attributes
cy.get('a').should('have.attr', 'href', '/about')

// DOM state
cy.get('input').should('have.value', 'text')
cy.get('button').should('be.disabled')
cy.get('[role="alert"]').should('be.visible')

// List items
cy.get('li').should('have.length', 3)
```

## Common Patterns

### Page Navigation

```typescript
it('navigates between pages', () => {
  cy.visit('/')
  cy.get('a[href="/blog"]').click()
  cy.url().should('include', '/blog')
  cy.get('h1').should('contain', 'Blog')
})
```

### Form Submission

```typescript
it('submits a form', () => {
  cy.visit('/contact')

  cy.get('input[name="name"]').type('John')
  cy.get('input[name="email"]').type('john@example.com')
  cy.get('textarea[name="message"]').type('Hello!')

  cy.get('button[type="submit"]').click()

  cy.get('.success-message').should('contain', 'Thank you')
})
```

### API Mocking

```typescript
it('displays mocked data', () => {
  // Intercept API call and return mock data
  cy.intercept('GET', '/api/users', {
    statusCode: 200,
    body: [
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
    ],
  }).as('getUsers')

  cy.visit('/users')
  cy.wait('@getUsers')

  cy.get('li').should('have.length', 2)
})
```

### Error Handling

```typescript
it('handles API errors', () => {
  cy.intercept('GET', '/api/data', { statusCode: 500 }).as('failRequest')

  cy.visit('/data')
  cy.wait('@failRequest')

  cy.get('[role="alert"]').should('contain', 'Failed to load data')
})
```

## Best Practices

### ✓ DO

- **Test critical user flows**: Signup, login, purchase, create post
- **Use real application state**: E2E tests hit the real app
- **Test from user perspective**: What users see and do
- **Keep tests independent**: Each test should be able to run alone
- **Use semantic selectors**: Role, label, text, not CSS classes
- **Mock only what's necessary**: APIs, external services, not your app
- **Wait for elements**: Use `.should()` to wait, not hard delays

```typescript
// ✓ GOOD: Waits for element, tests behavior
it('loads and displays users', () => {
  cy.visit('/users')
  cy.get('li').should('have.length.greaterThan', 0)
  cy.get('li').first().should('contain', 'Alice')
})
```

### ✗ DON'T

- **Test implementation details**: Don't test component state or hooks
- **Use hard delays**: `cy.wait(1000)` - bad, use `.should()` instead
- **Test library features**: Don't test that Cypress works
- **Test third-party libraries**: Assume they have their own tests
- **Make brittle selectors**: `.btn-style-v2` breaks when design changes
- **Test things together unnecessarily**: One feature per test

```typescript
// ✗ BAD: Hard waits, testing too much
it('tests everything', () => {
  cy.visit('/app')
  cy.wait(2000)  // ← BAD
  cy.get('.component-internal-state').should(...)  // ← BAD
  // Tests 5 different features in one test
})
```

## Debugging E2E Tests

### Run in Interactive Mode

```bash
pnpm test:e2e:open
```

- Opens Cypress UI
- Click test to run
- See each step
- Pause and inspect elements
- Step forward/backward

### View Videos

```bash
ls cypress/videos/
# Watch videos of failed tests for debugging
```

### Print Debug Info

```typescript
it('debugs', () => {
  cy.visit('/')

  cy.get('h1').then(($heading) => {
    console.log('Heading text:', $heading.text())
  })
})
```

### Check Logs

Tests show detailed logs in Cypress UI:

- Network requests/responses
- Element interactions
- Assertions passed/failed

## Requirements

- **Dev server running**: `pnpm dev` must be active
- **Base URL configured**: `cypress.config.ts` has `baseUrl: http://localhost:3000`
- **Tests need realistic URL**: Can't test `http://localhost:3000`, test real pages

## Tips

- **Test user-relevant features** (signup, login, create, search)
- **Use page objects** for complex tests:

  ```typescript
  // pages/LoginPage.ts
  export class LoginPage {
    visit() { cy.visit('/login') }
    login(email: string, password: string) {
      cy.get('input[type="email"]').type(email)
      cy.get('input[type="password"]').type(password)
      cy.get('button[type="submit"]').click()
    }
    assertError() { cy.get('[role="alert"]').should('be.visible') }
  }

  // Usage in test
  const page = new LoginPage()
  page.visit()
  page.login('user@example.com', 'password')
  page.assertError()
  ```

- **Keep tests fast**: <1 minute per test
- **Avoid test interdependencies**: Each test should be independent

## Resources

- [Cypress Docs](https://docs.cypress.io/)
- [Best Practices](https://docs.cypress.io/guides/references/best-practices)
- [Examples](https://docs.cypress.io/examples/examples/recipes)
- [Selectors](https://docs.cypress.io/guides/references/best-practices#Selecting-Elements)

## See Also

- [Unit Testing Guide](./README-unit.md) — How to write unit tests
- [Coverage Guide](./README-coverage.md) — Code coverage tracking
