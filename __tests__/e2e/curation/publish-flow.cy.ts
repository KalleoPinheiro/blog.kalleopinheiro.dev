/**
 * End-to-end curation flow (spec §2, Phase 8): a proposal and draft are
 * submitted through the Bearer-guarded routine endpoints (standing in for the
 * Ideate/Enrich routines, which call Claude), the admin approves each step and
 * publishes through the real UI, and the post appears on the public site.
 *
 * The routine key and admin credentials are read from the environment (wired in
 * `cypress.config.ts` → `cy.env()`), never hardcoded. The E2E run must provide
 * `ROUTINES_API_KEY` (and the admin creds used by `loginAsAdmin`); the test
 * fails fast with a clear message if they are absent.
 */

// Unique per run so re-runs never collide on the published slug.
const STAMP = Date.now();
const PROPOSAL_TITLE = `E2E proposta ${STAMP}`;
const DRAFT_TITLE = `E2E publicação ${STAMP}`;
const SLUG = `e2e-curation-${STAMP}`;

interface Enveloped<T> {
  success: boolean;
  data: T;
}

/**
 * Admin review/publish buttons are plain `onClick` handlers on client
 * components (no native `<form>` fallback), so a click that lands before
 * React finishes hydrating is silently swallowed — the button gets focus but
 * no request ever fires. Retry the click until the `curationAction` alias
 * observes a new match, rather than assuming the first click always lands
 * after hydration.
 */
function clickUntilRequestFires(buttonText: string, attemptsLeft = 8): void {
  cy.get("@curationAction.all")
    .its("length")
    .then((before) => {
      cy.contains("button", buttonText).click();
      cy.wait(250);
      cy.get("@curationAction.all")
        .its("length")
        .then((after) => {
          if (after > before) {
            return;
          }
          expect(
            attemptsLeft,
            `click on "${buttonText}" never triggered a curationAction request (hydration never completed)`,
          ).to.be.greaterThan(0);
          clickUntilRequestFires(buttonText, attemptsLeft - 1);
        });
    });
}

/** Retries the click until it registers, then waits on the single request it triggered. */
function clickAndWaitForAction(buttonText: string): void {
  clickUntilRequestFires(buttonText);
  cy.wait("@curationAction");
}

/** POSTs to a routine endpoint with the Bearer token + a fresh Idempotency-Key. */
function routinePost<T>(
  path: string,
  body: Cypress.RequestBody,
  apiKey: string,
) {
  return cy
    .request<Enveloped<T>>({
      method: "POST",
      url: path,
      headers: {
        authorization: `Bearer ${apiKey}`,
        "idempotency-key": `${path}-${STAMP}-${Math.random()}`,
      },
      body,
    })
    .its("body.data");
}

/**
 * Step 1–2: submit a pending proposal via the routine endpoint (rawItemId null →
 * nothing consumed) and approve it through the admin UI. Yields the proposal id
 * so the next step can chain the draft onto it.
 */
function createAndApproveProposal(apiKey: string): Cypress.Chainable<string> {
  // 1. Ideate output: a pending proposal.
  return routinePost<{ id: string }>(
    "/api/routines/proposals",
    {
      rawItemId: null,
      title: PROPOSAL_TITLE,
      angle: "Um ângulo de produção",
      targetAudience: "Engenheiros de plataforma",
      outline: ["Contexto", "Implementação", "Lições"],
    },
    apiKey,
  ).then((proposal) => {
    // 2. Admin approves the proposal on its detail page.
    cy.visit(`/admin/curation/proposals/${proposal.id}`);
    cy.contains(PROPOSAL_TITLE).should("be.visible");
    clickAndWaitForAction("aprovar"); // proposal is approved server-side
    return cy.wrap(proposal.id as string);
  });
}

/**
 * Step 3–4: submit a draft that consumes the approved proposal, then approve and
 * publish it through the admin UI.
 */
function createApproveAndPublishDraft(apiKey: string, proposalId: string) {
  // 3. Enrich output: a draft that consumes the approved proposal.
  routinePost<{ id: string }>(
    "/api/routines/drafts",
    {
      proposalId,
      title: DRAFT_TITLE,
      slug: SLUG,
      content: `# ${DRAFT_TITLE}\n\nConteúdo do post publicado via E2E.`,
      excerpt: "Resumo do post publicado via E2E.",
      tags: ["e2e"],
      category: "dev",
      coverImagePrompt: null,
    },
    apiKey,
  ).then((draft) => {
    // 4. Admin approves the draft, then publishes it.
    cy.visit(`/admin/curation/drafts/${draft.id}`);
    cy.contains(DRAFT_TITLE).should("be.visible");
    clickAndWaitForAction("aprovar"); // draft is approved server-side
    // Re-visit for a fresh render that shows the publish control.
    cy.visit(`/admin/curation/drafts/${draft.id}`);
    clickAndWaitForAction("publicar"); // draft is published, Post created
  });
}

/** Step 5: the published post is live on the public site. */
function verifyPublishedPost() {
  cy.visit(`/posts/${SLUG}`);
  cy.contains("h1", DRAFT_TITLE).should("be.visible");
}

describe("Fluxo de curadoria → publicação", () => {
  it("aprova proposta e rascunho e publica o post no site", () => {
    cy.env(["ROUTINES_API_KEY"]).then((env) => {
      const apiKey = env.ROUTINES_API_KEY as string | undefined;
      // Fail fast with a clear message rather than sending a blank Bearer token.
      expect(
        apiKey,
        "ROUTINES_API_KEY must be provided to the E2E run",
      ).to.be.a("string").and.not.be.empty;
      const key = apiKey as string;

      cy.loginAsAdmin();
      // Admin mutations run as Server Actions that POST to the page path. Wait on
      // those POSTs (not the client-side router.refresh) and re-visit for a fresh
      // server render, so the assertions are deterministic.
      cy.intercept("POST", "**/admin/curation/**").as("curationAction");

      createAndApproveProposal(key).then((proposalId) => {
        createApproveAndPublishDraft(key, proposalId);
        verifyPublishedPost();
      });
    });
  });
});
