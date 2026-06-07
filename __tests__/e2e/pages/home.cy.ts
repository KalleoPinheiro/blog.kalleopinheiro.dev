/**
 * Home page E2E. Asserts the page's *intent* — it renders the seeded editorial
 * content (the featured curated post and the latest-articles list) and its
 * links navigate to the corresponding article — rather than only that the page
 * is non-blank.
 */
describe("Home page", () => {
  const FEATURED_TITLE =
    "Um modelo mental honesto sobre React Server Components";
  const FEATURED_HREF = "/posts/rsc-mental-model";

  beforeEach(() => {
    cy.visit("/");
  });

  it("destaca o artigo em evidência com link para o artigo", () => {
    cy.contains("Em destaque").should("be.visible");
    cy.contains(FEATURED_TITLE).should("be.visible");
    cy.get(`a[href="${FEATURED_HREF}"]`).should("exist");
  });

  it("lista os últimos artigos com links navegáveis", () => {
    cy.contains("h2", "Últimos artigos").should("be.visible");
    cy.get('a[href^="/posts/"]').should("have.length.greaterThan", 1);
  });

  it("navega para o artigo ao clicar no card em destaque", () => {
    cy.get(`a[href="${FEATURED_HREF}"]`).first().click();

    cy.url().should("include", FEATURED_HREF);
    cy.contains(FEATURED_TITLE).should("be.visible");
  });
});
