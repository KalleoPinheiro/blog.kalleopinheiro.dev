/**
 * End-to-end curation flow (spec §2, Phase 8): a proposal and draft are
 * submitted through the Bearer-guarded routine endpoints (standing in for the
 * Ideate/Enrich routines, which call Claude), the admin approves each step and
 * publishes through the real UI, and the post appears on the public site.
 *
 * The routine key is a fixed test value that must match `ROUTINES_API_KEY` in
 * the server's env (`.github/workflows/test-e2e.yml` job env and the `test:ci`
 * script). `Cypress.env()` is disabled (`allowCypressEnv: false`), so the value
 * is a literal here rather than read from the environment.
 */
const ROUTINES_API_KEY = "e2e-routines-key-0123456789abcdef";

// Unique per run so re-runs never collide on the published slug.
const STAMP = Date.now();
const PROPOSAL_TITLE = `E2E proposta ${STAMP}`;
const DRAFT_TITLE = `E2E publicação ${STAMP}`;
const SLUG = `e2e-curation-${STAMP}`;

interface Enveloped<T> {
  success: boolean;
  data: T;
}

/** POSTs to a routine endpoint with the Bearer token + a fresh Idempotency-Key. */
function routinePost<T>(path: string, body: Cypress.RequestBody) {
  return cy
    .request<Enveloped<T>>({
      method: "POST",
      url: path,
      headers: {
        authorization: `Bearer ${ROUTINES_API_KEY}`,
        "idempotency-key": `${path}-${STAMP}-${Math.random()}`,
      },
      body,
    })
    .its("body.data");
}

describe("Fluxo de curadoria → publicação", () => {
  it("aprova proposta e rascunho e publica o post no site", () => {
    cy.loginAsAdmin();

    // 1. Ideate output: a pending proposal (rawItemId null → no item to consume).
    routinePost<{ id: string }>("/api/routines/proposals", {
      rawItemId: null,
      title: PROPOSAL_TITLE,
      angle: "Um ângulo de produção",
      targetAudience: "Engenheiros de plataforma",
      outline: ["Contexto", "Implementação", "Lições"],
    }).then((proposal) => {
      // 2. Admin approves the proposal on its detail page.
      cy.visit(`/admin/curation/proposals/${proposal.id}`);
      cy.contains(PROPOSAL_TITLE).should("be.visible");
      cy.contains("button", "aprovar").click();
      // Once approved, the pending-only review controls disappear.
      cy.contains("button", "aprovar").should("not.exist");

      // 3. Enrich output: a draft that consumes the approved proposal.
      routinePost<{ id: string }>("/api/routines/drafts", {
        proposalId: proposal.id,
        title: DRAFT_TITLE,
        slug: SLUG,
        content: `# ${DRAFT_TITLE}\n\nConteúdo do post publicado via E2E.`,
        excerpt: "Resumo do post publicado via E2E.",
        tags: ["e2e"],
        category: "dev",
        coverImagePrompt: null,
      }).then((draft) => {
        // 4. Admin approves the draft, then publishes it.
        cy.visit(`/admin/curation/drafts/${draft.id}`);
        cy.contains(DRAFT_TITLE).should("be.visible");
        cy.contains("button", "aprovar").click();
        // After approval the publish control appears; publish creates the Post.
        cy.contains("button", "publicar").click();
        cy.contains("button", "publicar").should("not.exist");

        // 5. The published post is live on the public site.
        cy.visit(`/posts/${SLUG}`);
        cy.contains("h1", DRAFT_TITLE).should("be.visible");
      });
    });
  });
});
