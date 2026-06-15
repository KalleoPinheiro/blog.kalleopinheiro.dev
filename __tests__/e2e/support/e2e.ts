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
       * Signs in as the admin via the real login form and caches the session
       * cookie across tests (`cy.session`). Credentials are read from the
       * environment (`E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`) — never hardcoded
       * — and must match the admin the E2E server seeds.
       */
      loginAsAdmin(): Chainable<void>;
    }
  }
}

Cypress.Commands.add("loginAsAdmin", () => {
  cy.env(["E2E_ADMIN_EMAIL", "E2E_ADMIN_PASSWORD"]).then((env) => {
    const email = env.E2E_ADMIN_EMAIL as string | undefined;
    const password = env.E2E_ADMIN_PASSWORD as string | undefined;
    // Fail fast with a clear message instead of submitting blank credentials.
    expect(email, "E2E_ADMIN_EMAIL must be provided to the E2E run").to.be.a(
      "string",
    ).and.not.be.empty;
    expect(
      password,
      "E2E_ADMIN_PASSWORD must be provided to the E2E run",
    ).to.be.a("string").and.not.be.empty;

    // Key the cached session by email so a credential change invalidates it.
    cy.session(["admin", email as string], () => {
      cy.visit("/login");
      cy.get('input[name="email"]').type(email as string);
      // `log: false` keeps the password out of the Cypress command log,
      // videos, and screenshots.
      cy.get('input[name="password"]').type(password as string, {
        log: false,
      });
      cy.get('button[type="submit"]').click();
      cy.url().should("include", "/admin");
    });
  });
});

export {};
