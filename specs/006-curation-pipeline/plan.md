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

| #   | Name                            | Deliverable                                            | Blocker |
| --- | ------------------------------- | ------------------------------------------------------ | ------- |
| 0   | Discovery & Contracts           | Spec docs only (no code)                               | —       |
| 1   | Persistence Foundation + Domain | Docker Postgres, Drizzle migrations, Postgres adapters | Phase 0 |
| 2   | Approval UI                     | `/admin/curation` CRUD pages                           | Phase 1 |
| 3   | Web Push                        | VAPID, service worker, SW registration                 | Phase 2 |
| 4   | Routine Endpoints               | Server-to-server Bearer API                            | Phase 2 |
| 5   | Claude Code Routines            | Ingest / Ideate / Enrich-and-Write                     | Phase 4 |
| 6   | Auto-publish                    | `createPost` reuse, LinkedIn, cover image              | Phase 5 |
| 7   | Production Database (Supabase)  | Provision Supabase + pooling; run migrations           | Phase 6 |
| 8   | Quality & Ops                   | E2E, runbook, observability                            | Phase 7 |

> **Architectural gaps** found in the Phase 0 review are tracked in
> [`gaps.md`](gaps.md). The persistence decision that resolves G1/G13 is detailed
> in [`persistence.md`](persistence.md).

---

## Phase 0 — Discovery & Contracts _(current)_

**Goal**: Produce spec artefacts only. No executable code lands in `main`.

Deliverables (all in `specs/006-curation-pipeline/`):

- `plan.md` (this file) — roadmap registered in repo
- `spec.md` — Phase 0 detail: domain entities, state machines, security model,
  env vars, OpenAPI contracts

---

## Phase 1 — Persistence Foundation + Domain

**Goal**: Stand up a real PostgreSQL database (Docker locally, Supabase in
production via a single `DATABASE_URL`) and implement the four domain entities
on top of it behind the existing async repository ports. **Resolves G1/G13** —
full plan in [`persistence.md`](persistence.md).

> **Scope note — intentional increase**: Phase 1 does **not** only add the
> Curation tables. It also **migrates the existing `posts` and `users`
> repositories from in-memory to Postgres**. Rationale: all three modules shared
> the same in-memory singleton and therefore the same G1 defect (not durable
> across routine processes / serverless instances); leaving Posts/Users in-memory
> would mean the blog's own content still cannot persist in production. Migrating
> them now — behind the already-async ports, so controllers/pages/routes are
> untouched — is the smallest change that actually closes G1.

**Persistence foundation** (applies to all modules — posts, users, curation):

```text
docker-compose.yml                       ← local postgres:17-alpine
drizzle.config.ts                        ← drizzle-kit config
src/modules/shared/database/
  client.ts            ← getDb(): postgres.js + Drizzle singleton (DATABASE_URL)
  schema/              ← Drizzle tables (posts, users, raw-items, proposals, drafts, push-subscriptions)
  migrations/          ← drizzle-kit generated SQL (committed)
  seed.ts              ← idempotent UPSERT seed (admin user, curated posts)
  in-memory-database.ts ← retained for UNIT TESTS only
```

Factory selection (no silent fallback): `DATABASE_URL` present → Postgres
adapter (dev/CI/prod); absent → in-memory adapter **only in explicit test mode**
(`NODE_ENV === "test"` or `USE_IN_MEMORY === "true"`), otherwise throw and fail
fast.

**Curation domain**:

```text
src/modules/curation/
  domain/
    raw-item.schema.ts      ← zod + .openapi()
    proposal.schema.ts
    draft.schema.ts
    push-subscription.schema.ts
    curation.types.ts
  data/
    raw-item.repository.ts        (port + Postgres + in-memory adapters)
    proposal.repository.ts
    draft.repository.ts
    push-subscription.repository.ts
  domain/transitions.ts     ← canTransition() state guard (addresses G3)
  api/
    curation.controller.ts  ← pure async functions
```

New package scripts: `db:up`, `db:down`, `db:generate`, `db:migrate`,
`db:seed`, `db:reset`. CI gains a Postgres service + migration step.

TDD: unit tests for all schemas, repositories (in-memory), transitions, and
controllers (≥ 90% coverage); optional integration tests against the compose DB.

**Acceptance criteria**:

- `docker compose up` brings up `postgres:17-alpine`; `db:migrate` + `db:seed`
  populate a fresh database idempotently.
- `getPostRepository()` / `getUserRepository()` / curation factories return the
  Postgres adapter when `DATABASE_URL` is set, the in-memory adapter only in
  explicit test mode, and **throw** when `DATABASE_URL` is missing outside test
  mode — with **no changes** to controllers, pages, route handlers, or Server
  Actions.
- Existing Posts and Users behavior (public site, `/admin`, auth) is unchanged
  against the Postgres adapter; existing tests stay green.
- CI provisions a Postgres service, runs migrations, and the unit suite (with the
  in-memory adapter) keeps ≥ 90% coverage.

**Estimation**: larger than the original "in-memory only" Phase 1 — the added
Posts/Users migration plus DB tooling (compose, `drizzle.config.ts`, migrations,
seed rewrite, `db:*` scripts, CI service) is roughly a +40–50% effort increase
over implementing the Curation domain alone.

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

**Goal**: Build the push **infrastructure** so the admin can be notified on
mobile. The **trigger** (firing a push when a proposal/draft arrives) is wired in
Phase 4, where the submission controllers exist — so push is owned by those
controllers, not a stand-alone endpoint (G6).

Key files:

```text
public/sw.js                     ← service worker (push event handler)
src/app/api/push/
  subscribe/route.ts             ← save PushSubscription (admin session)
  unsubscribe/route.ts           ← remove subscription (admin session)
src/modules/curation/services/
  web-push.service.ts            ← sendPush(payload) via web-push (VAPID),
                                   an IN-PROCESS service, not an HTTP endpoint
```

There is **no** public/`send` HTTP route: dispatching a push is an internal
function call, so it needs no separate auth surface. Phase 3 is testable in
isolation via a manual "send test notification" admin action (calls `sendPush`
to the current user's subscription).

**Mobile platform requirements (G8)**:

- **iOS/Safari** only delivers Web Push when the site is **installed as a PWA**
  (Add to Home Screen). Ship a `manifest.webmanifest` (+ icons) and document the
  install step, or the "approve from mobile" goal fails on iPhone.
- The VAPID public key must be **client-exposed** as
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the browser passes it to
  `pushManager.subscribe`). Only `VAPID_PRIVATE_KEY` stays server-side.
- **Permission UX**: an admin-facing "Enable notifications" control that requests
  `Notification.requestPermission()`, registers the service worker, calls
  `pushManager.subscribe({ applicationServerKey })`, and POSTs the subscription
  to `/api/push/subscribe`. Handle denied/unsupported states gracefully.

Env vars: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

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

**Push trigger (G6)**: on a successful proposal/draft submission, the controller
calls the Phase 3 `sendPush()` service to notify the admin — a **best-effort,
post-commit** side effect (same discipline as G5 §2.5; failure never fails the
submission). This is where the Phase 3 push capability is actually triggered, so
the end-to-end "new item → push" flow is exercisable from Phase 4 onward.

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

**Execution model (G12)** — "Routines" are **scheduled Node scripts that call
the Claude API via the Anthropic SDK** (`ANTHROPIC_API_KEY`), **not** the Claude
Code CLI / headless agent. Each script runs to completion on its cron tick
(GitHub Actions or external scheduler), makes its model calls through the SDK,
and POSTs results to the Phase 4 Bearer endpoints. No interactive agent loop, no
filesystem/tool access — just `fetch` + the Anthropic SDK. The name "Claude Code
Routines" refers to these jobs, not to Claude Code itself.

---

## Phase 6 — Automated Publication

**Goal**: When an admin approves a draft, publish it with clear atomicity
boundaries (see spec §2.5 — G5):

- **Critical (one DB transaction, all-or-nothing)**: `createPost()` via the
  existing PostRepository port **and** transition the Draft `approved →
  published` + set `publishedPostId`. Retryable; idempotent (`409` on
  re-publish).
- **Best-effort (post-commit, retryable, never reverts)**: cover-image
  generation (DALL-E / Stable Diffusion, unless already produced at draft stage
  per G11) and the LinkedIn article cross-post, each keyed by Post id.

Server action extension in `curation.actions.ts`: `publishDraft(id)`.

Env vars: `OPENAI_API_KEY`, `LINKEDIN_ACCESS_TOKEN`.

---

## Phase 7 — Production Database (Supabase)

**Goal**: Provision the production PostgreSQL database on Supabase. Because the
Postgres adapters already exist from Phase 1 (same engine, reached via
`DATABASE_URL`), this is **provisioning — not an adapter rewrite**.

Steps:

1. Create the Supabase project; obtain the **pooled** connection string
   (transaction mode, PgBouncer, port `6543`) for the app runtime and the
   **direct** connection (port `5432`) for migrations.
2. Set the production `DATABASE_URL` (pooled); configure `postgres.js`
   serverless pooling (`max: 1`, `prepare: false`) — see
   [`persistence.md`](persistence.md) §8.
3. Run `drizzle-kit migrate` against the direct connection.
4. Run the idempotent seed; smoke-test.

No new repository files. `SUPABASE_ANON_KEY` is **not** required for server-side
persistence (we connect via the Postgres wire protocol, not PostgREST).

---

## Phase 8 — Quality & Operations

**Goal**: Ship with confidence.

- **E2E (Cypress)**: full curation flow — ingest → ideate → approve → enrich →
  approve → publish.
- **Runbook** (`docs/runbook-curation.md`): how to rotate API keys (incl.
  `ROUTINES_API_KEY` — rotate env, redeploy, update each routine secret; G14),
  run routines manually, roll back a publication.
- **Observability**: structured JSON logging (pino) on routine runs + push
  delivery; Vercel Analytics for page metrics.
- **Coverage gate**: 90% enforced in CI for `src/modules/curation/`.

---

## Decision Log

| Date       | Decision                                                                                                                | Rationale                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-06-04 | Produce spec docs first (Phase 0), no code                                                                              | Avoids scope creep; keeps `main` stable                                                                                                                                                       |
| 2026-06-04 | Bearer token for Routines, cookie JWT for admin                                                                         | Different clients; two separate auth boundaries                                                                                                                                               |
| 2026-06-04 | ~~In-memory adapters first, Supabase in Phase 7~~ **Superseded**                                                        | See next row                                                                                                                                                                                  |
| 2026-06-04 | **Real Postgres from Phase 1**: Docker local + Supabase prod, single `DATABASE_URL`; in-memory kept for unit tests only | Resolves G1/G13 — in-memory singleton is not shared across routine processes nor durable across serverless instances. Same engine local/prod = parity. See [`persistence.md`](persistence.md) |
| 2026-06-04 | Connect via Postgres wire protocol (Drizzle + postgres.js), not the Supabase JS SDK                                     | One adapter for both local Docker and Supabase; `SUPABASE_ANON_KEY` not needed server-side                                                                                                    |
| 2026-06-04 | `zod-to-openapi` for all new schemas                                                                                    | Single source of truth; auto-generates OpenAPI docs                                                                                                                                           |
| 2026-06-04 | Web Push via VAPID (web-push npm)                                                                                       | Standards-based; works on all platforms without third-party service                                                                                                                           |
| 2026-06-07 | **No `reviewedBy` provenance field** (G10 Accepted)                                                                     | Single-admin blog — the actor is always the one admin, so `reviewedAt`/`approvedAt` suffice. YAGNI; revisit only if multi-admin is ever introduced                                            |
| 2026-06-07 | **Routines = scheduled Node scripts using the Anthropic SDK**, not the Claude Code headless agent (G12)                 | `ANTHROPIC_API_KEY` is an API key; routines run to completion on cron and POST to Bearer endpoints. No interactive agent/tool loop                                                            |
