# Curation Pipeline — 8-Phase Roadmap

**Created**: 2026-06-04  
**Status**: Phase 0 in progress  
**Owner**: Kalleo Pinheiro

---

## Vision

Build a human-in-the-loop content curation pipeline where autonomous Claude Code
Routines discover, ideate, and draft posts — but a human (admin) approves every
publication step via the `/admin/curation` panel. Web Push keeps the admin
notified on mobile so no item falls through the cracks.

---

## Phase Overview

| # | Name | Deliverable | Blocker |
|---|------|-------------|---------|
| 0 | Discovery & Contracts | Spec docs only (no code) | — |
| 1 | Domain + Persistence | `curation` module, in-memory, async ports | Phase 0 |
| 2 | Approval UI | `/admin/curation` CRUD pages | Phase 1 |
| 3 | Web Push | VAPID, service worker, SW registration | Phase 2 |
| 4 | Routine Endpoints | Server-to-server Bearer API | Phase 2 |
| 5 | Claude Code Routines | Ingest / Ideate / Enrich-and-Write | Phase 4 |
| 6 | Auto-publish | `createPost` reuse, LinkedIn, cover image | Phase 5 |
| 7 | Supabase Migration | Swap in-memory adapters for Postgres | Phase 6 |
| 8 | Quality & Ops | E2E, runbook, observability | Phase 7 |

---

## Phase 0 — Discovery & Contracts *(current)*

**Goal**: Produce spec artefacts only. No executable code lands in `main`.

Deliverables (all in `specs/006-curation-pipeline/`):

- `plan.md` (this file) — roadmap registered in repo
- `spec.md` — Phase 0 detail: domain entities, state machines, security model,
  env vars, OpenAPI contracts

---

## Phase 1 — Domain + Persistence

**Goal**: Implement the four domain entities with in-memory adapters behind
async repository ports (same pattern as `PostRepository` / `UserRepository`).

Key files:

```text
src/modules/curation/
  domain/
    raw-item.schema.ts      ← zod + .openapi()
    proposal.schema.ts
    draft.schema.ts
    push-subscription.schema.ts
    curation.types.ts
  data/
    raw-item.repository.ts
    proposal.repository.ts
    draft.repository.ts
    push-subscription.repository.ts
  api/
    curation.controller.ts  ← pure async functions
```

`InMemoryDatabase` extended with four new `Map<string, T>` tables:

- `rawItems`, `proposals`, `drafts`, `pushSubscriptions`

TDD: unit tests for all schemas, repositories, and controllers (≥ 90% coverage).

---

## Phase 2 — Approval UI

**Goal**: Admin panel pages for reviewing and acting on proposals and drafts.

```text
src/app/admin/curation/
  page.tsx              ← dashboard (counts per status)
  proposals/
    page.tsx            ← list of pending proposals
    [id]/page.tsx       ← detail + approve / reject / request revision
  drafts/
    page.tsx            ← list of pending drafts
    [id]/page.tsx       ← detail + edit / approve → publishes
```

Server actions:

```text
src/modules/curation/actions/curation.actions.ts
  approveProposal / rejectProposal / requestRevision
  approveDraft / requestDraftEdit
```

---

## Phase 3 — Web Push Notifications

**Goal**: Admin receives push notification on mobile whenever a new proposal or
draft needs review.

Key files:

```text
public/sw.js                     ← service worker (push event handler)
src/app/api/push/
  subscribe/route.ts             ← save PushSubscription
  unsubscribe/route.ts           ← remove subscription
  send/route.ts                  ← internal endpoint to trigger push (server-only)
src/modules/curation/services/
  web-push.service.ts            ← sendPush(payload) using web-push (VAPID)
```

Env vars: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

---

## Phase 4 — Server-to-Server Routine Endpoints (Bearer)

**Goal**: Expose REST endpoints that Claude Code Routines call with a Bearer
token. Completely separate auth boundary from the cookie-based admin session.

```text
src/app/api/routines/
  raw-items/route.ts        ← POST  (ingest new raw items)
  proposals/route.ts        ← POST  (submit ideation results)
  drafts/route.ts           ← POST  (submit enriched draft)
  drafts/[id]/route.ts      ← PATCH (enrich existing draft)
```

Auth middleware guard: `requireBearerToken()` reads `Authorization: Bearer <ROUTINES_API_KEY>`.

Env vars: `ROUTINES_API_KEY`.

---

## Phase 5 — Claude Code Routines

**Goal**: Three autonomous routines that run on a schedule (via GitHub Actions
cron or external scheduler) and call the Phase 4 endpoints.

```text
routines/
  ingest.ts      ← discover RSS / social signals → POST /api/routines/raw-items
  ideate.ts      ← pick top raw items → generate proposals → POST /api/routines/proposals
  enrich.ts      ← pick approved proposals → write full draft → POST /api/routines/drafts
```

Each routine is a standalone Node script: `pnpm tsx routines/<name>.ts`.

---

## Phase 6 — Automated Publication

**Goal**: When an admin approves a draft, the system automatically:

1. Calls `createPost()` (reusing the existing PostRepository port).
2. Generates a cover image (DALL-E or Stable Diffusion).
3. Posts a LinkedIn article summary (LinkedIn API).

Server action extension in `curation.actions.ts`: `publishDraft(id)`.

Env vars: `OPENAI_API_KEY`, `LINKEDIN_ACCESS_TOKEN`.

---

## Phase 7 — Supabase Production Migration

**Goal**: Replace all in-memory adapters with Postgres-backed adapters without
touching controllers, pages, or actions (DIP payoff).

New files:

```text
src/modules/curation/data/
  supabase-raw-item.repository.ts
  supabase-proposal.repository.ts
  supabase-draft.repository.ts
  supabase-push-subscription.repository.ts
src/modules/posts/data/
  supabase-post.repository.ts
src/modules/auth/data/
  supabase-user.repository.ts
src/modules/shared/database/
  supabase-client.ts   ← createClient singleton
```

Factory switch controlled by `DATABASE_URL` env var presence:

- defined → Supabase adapter
- undefined → in-memory adapter (dev/test)

Env vars: `DATABASE_URL` (Supabase connection string), `SUPABASE_ANON_KEY`.

---

## Phase 8 — Quality & Operations

**Goal**: Ship with confidence.

- **E2E (Cypress)**: full curation flow — ingest → ideate → approve → enrich →
  approve → publish.
- **Runbook** (`docs/runbook-curation.md`): how to rotate API keys, run routines
  manually, roll back a publication.
- **Observability**: structured JSON logging (pino) on routine runs + push
  delivery; Vercel Analytics for page metrics.
- **Coverage gate**: 90% enforced in CI for `src/modules/curation/`.

---

## Decision Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-06-04 | Produce spec docs first (Phase 0), no code | Avoids scope creep; keeps `main` stable |
| 2026-06-04 | Bearer token for Routines, cookie JWT for admin | Different clients; two separate auth boundaries |
| 2026-06-04 | In-memory adapters first, Supabase in Phase 7 | Matches existing `PostRepository` pattern; DIP ensures free swap |
| 2026-06-04 | `zod-to-openapi` for all new schemas | Single source of truth; auto-generates OpenAPI docs |
| 2026-06-04 | Web Push via VAPID (web-push npm) | Standards-based; works on all platforms without third-party service |
