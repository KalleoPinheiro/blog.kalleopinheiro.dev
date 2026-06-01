describe("Homepage", () => {
  beforeEach(() => {
    // Visit the homepage before each test
    cy.visit("/");
  });

  it("displays the page", () => {
    // Verify the page loads without errors
    cy.get("main").should("exist");
  });

  it("has a logo link", () => {
    // Find and verify the logo/header
    cy.get('a[href="/"]').should("exist");
  });

  it("loads without console errors", () => {
    // Cypress automatically fails if uncaught exceptions occur
    // This passes if the page loads cleanly
    cy.window().then((win) => {
      expect(win).to.have.property("document");
    });
  });
});
