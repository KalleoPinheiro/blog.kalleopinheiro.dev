// This file runs before each test file
Cypress.on("uncaught:exception", (err) => {
  // Ignore certain errors that don't break the app
  if (err.message.includes("ResizeObserver")) {
    return false;
  }
});

declare global {
  namespace Cypress {
    interface Chainable {
      /**
       * Signs in as the seeded admin via the real login form and caches the
       * session cookie across tests (`cy.session`). Credentials match the
       * in-memory seed defaults used in CI (`admin@blog.dev` / `admin123`).
       */
      loginAsAdmin(): Chainable<void>;
    }
  }
}

Cypress.Commands.add("loginAsAdmin", () => {
  cy.session("admin", () => {
    cy.visit("/login");
    cy.get('input[name="email"]').type(
      Cypress.env("ADMIN_EMAIL") || "admin@blog.dev",
    );
    cy.get('input[name="password"]').type(
      Cypress.env("ADMIN_PASSWORD") || "admin123",
    );
    cy.get('button[type="submit"]').click();
    cy.url().should("include", "/admin");
  });
});

export {};
