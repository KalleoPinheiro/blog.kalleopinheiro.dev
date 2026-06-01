describe("Home Page", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("loads homepage successfully", () => {
    cy.url().should("eq", "http://localhost:3000/");
  });

  it("displays main content", () => {
    cy.get("body").should("be.visible");
  });

  it("page is not blank", () => {
    cy.get("html").invoke("html").should("have.length.greaterThan", 100);
  });
});
