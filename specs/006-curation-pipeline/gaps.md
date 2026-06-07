# Architectural Gaps — Curation Pipeline

**Created**: 2026-06-04
**Status**: Living document — updated as gaps are resolved
**Scope**: Conceptual/architectural review of `plan.md` + `spec.md` (Phase 0)

This document tracks the architectural and conceptual gaps found during the
Phase 0 review of the curation pipeline. It is the single source of truth for
**which gaps are open, planned, resolved, or consciously accepted**.

## Status legend

| Status | Meaning |
|--------|---------|
| 🔴 Open | Identified, no resolution decided yet |
| 🟡 Planned | Resolution agreed; documented; not yet implemented |
| 🟢 Resolved | Resolution agreed and reflected in spec/plan (or implemented) |
| ⚪ Accepted | Conscious decision to not address (YAGNI / out of scope) |

## Summary table

| ID | Severity | Status | Title | Resolution / Notes |
|----|----------|--------|-------|--------------------|
| G1 | Critical | 🟢 Resolved | In-memory persistence incompatible with routines + serverless | Docker Postgres local + Supabase prod via single `DATABASE_URL` adapter — see [`persistence.md`](persistence.md) |
| G2 | Critical | 🟢 Resolved | No "consumed" terminal state → reprocessing/duplicates | `RawItem` gains terminal `ideated`; `Proposal` gains terminal `drafted`; consumption is an atomic side effect of proposal/draft creation (spec §2.1, §2.2, §5.2) |
| G3 | Critical | 🟢 Resolved | State-transition validation has no owner (anemic model) | Pure `nextState(entity, from, event)` guard in `transitions.ts` is the only path to change status; illegal moves → `409`; compare-and-set persistence (spec §2.4) |
| G4 | Critical | 🟢 Resolved | Ingest without idempotency/dedup | Canonical `sourceUrl` unique + upsert; `Idempotency-Key` header on routine POSTs replays original response (spec §1.1, §5.2) |
| G5 | High | 🟢 Resolved | Publication is multi-side-effect without atomicity | Critical DB transaction (`createPost` + Draft→published); cover + LinkedIn are post-commit best-effort, keyed, never revert (spec §2.5) |
| G6 | High | 🟢 Resolved | Push trigger ownership + phase ordering | `sendPush()` is an in-process service called by the Phase 4 submission controllers (best-effort, post-commit); no public `send` route; Phase 3 = push infra, trigger wired in Phase 4 (spec §5.2, plan Phases 3-4) |
| G7 | High | 🔴 Open | Draft slug uniqueness crosses module boundary | Validate slug uniqueness at publish time, not at draft creation |
| G8 | High | 🔴 Open | Mobile push platform barriers untreated | iOS PWA requirement; `NEXT_PUBLIC_VAPID_PUBLIC_KEY`; permission UX |
| G9 | Medium | 🔴 Open | No pagination contract on list endpoints | Reuse `ListQuery` pattern (limit/offset/cursor) |
| G10 | Medium | 🔴 Open | No provenance (`reviewedBy`) | Decision needed (single-admin → possibly Accepted) |
| G11 | Medium | 🟡 Planned | Cover image generated at publish, outside human review | `Post`/`Draft` get optional `coverImageUrl`; generate at draft stage (field add deferred to Phase 1/6) |
| G12 | Medium | 🔴 Open | "Claude Code Routine" vs Claude API ambiguity | Define execution model (agent headless vs SDK) |
| G13 | Medium | 🟢 Resolved | Supabase migration ≠ "swap adapters" | Same engine (Postgres) from day one — see [`persistence.md`](persistence.md) |
| G14 | Medium | 🔴 Open | Bearer token compare not timing-safe; no rotation | `timingSafeEqual`; rotation in runbook |
| G15 | Low | 🔴 Open | `estimatedReadingTimeMinutes` premature on Proposal | Derive from Draft content; consider removing |
| G16 | Low | 🔴 Open | `reviewedAt` reset semantics on resubmit undefined | Define reset behavior on `revision_requested → pending` |
| G17 | Low | 🔴 Open | Push payload not specified | Minimal payload (id + type); SW fetches detail |

---

## Detailed entries

### G1 — In-memory persistence incompatible with routines + serverless 🟢

**Severity**: Critical · **Status**: Resolved (design)

The `InMemoryDatabase` singleton is **per-process**. Routines (Phase 5) run as
separate processes and serverless deployments (Vercel) spread requests across
ephemeral instances, so in-memory state is neither shared nor durable.

**Resolution**: Adopt a real PostgreSQL database from Phase 1 — **Docker +
docker-compose locally**, **Supabase in production** — both reached through a
single Postgres connection (`DATABASE_URL`). In-memory adapters are retained
only for unit tests. Full plan in [`persistence.md`](persistence.md).

This also resolves **G13** (Supabase is no longer a risky late swap — it is the
same engine from day one) and removes the ephemeral-data-loss risk.

### G2 — No "consumed" terminal state 🟢

`RawItem` stayed `queued` after the Ideate routine consumed it, and `Proposal`
stayed `approved` after the Enrich routine drafted it → both got re-picked on the
next cron run, producing duplicate Proposals/Drafts.

**Resolution** (spec §2.1, §2.2, §5.2):

- `RawItem` gains a terminal **`ideated`** state: `queued → ideated` when a
  `Proposal` is created from it. The Ideate query and ingest dedup exclude
  `ideated`/`discarded`.
- `Proposal` gains a terminal **`drafted`** state: `approved → drafted` when a
  `Draft` is created from it. The Enrich query selects `approved` proposals not
  yet `drafted`, so each is drafted exactly once.
- Both transitions are **atomic compare-and-set side effects** of the existing
  `POST /api/routines/proposals` and `POST /api/routines/drafts` calls (no new
  endpoints), returning `409` if the parent is not in the expected state.

**Residual**: protects against re-picking across cron runs; full idempotency
against in-flight retries of the same POST is tracked in **G4**.

### G3 — State-transition validation has no owner 🟢

Transitions were tabulated in `spec.md` but nothing enforced them. A raw
`update(id, { status })` could perform illegal jumps (e.g. `published →
pending`).

**Resolution** (spec §2.4): a pure state-guard domain service
(`src/modules/curation/domain/transitions.ts`) holds the transition tables as the
single source of truth and exposes `nextState(entity, from, event)` — the only
way to compute a new `status`. Every write path (admin actions, routine
endpoints, the G2 consume side effects, publish) goes through it; repositories
expose intent-named transition methods and never accept an external `status`.
Illegal moves throw `IllegalTransitionError` → HTTP `409`, and the persisted
update is a compare-and-set on the current state (optimistic concurrency),
backing the atomic claim from G2 and feeding into G4.

### G4 — Ingest without idempotency/dedup 🟢

Scheduled RSS ingest re-reads the same feed each run; without `sourceUrl`
uniqueness (covering `discarded` items too), duplicates accumulate and
human-discarded items resurface.

**Resolution** (spec §1.1, §5.2):

- **Content dedup**: canonical `sourceUrl` is unique; ingest upserts
  (`ON CONFLICT DO NOTHING`), so re-reading a feed is a no-op and
  `discarded`/`ideated` items never resurface.
- **Request idempotency**: every routine `POST` requires an `Idempotency-Key`
  header; the server persists the key + outcome in an infrastructure table
  (`idempotency_keys`) and replays the original response without re-applying side
  effects, so cron re-deliveries can't create duplicate proposals/drafts.
- Idempotent replay returns the original `201`; a different request hitting an
  already-consumed parent still gets the G2/G3 `409`.

### G5 — Publication multi-side-effect without atomicity 🟢

`publishDraft` performed `createPost` + cover-image generation + LinkedIn post;
a partial failure (post created, LinkedIn fails) left an undefined state.

**Resolution** (spec §2.5, plan Phase 6):

- **Critical core** — one DB transaction: `createPost` **and** the Draft
  `approved → published` transition (+ `publishedPostId`) commit all-or-nothing.
  Retryable; idempotent via the §2.4 compare-and-set (`409` on re-publish).
- **Best-effort side effects** — cover-image generation (unless already done at
  draft stage per G11) and the LinkedIn cross-post run post-commit, retryable,
  keyed by Post id (no duplicates), and **never revert** the publication;
  failures are logged and surfaced in the admin UI for manual retry.

### G6 — Push trigger ownership + phase ordering 🟢

Phase 3 (Push) preceded Phase 4 (the endpoints that create proposals/drafts
which trigger the push), so it couldn't be tested end-to-end in isolation, and
the trigger was a stand-alone `send/route.ts` with an unclear auth surface.

**Resolution** (spec §5.2, plan Phases 3-4):

- **Ownership**: `sendPush()` is an **in-process service**, not an HTTP route.
  The Phase 4 proposal/draft submission controllers call it directly as a
  **best-effort, post-commit** side effect (G5 §2.5 discipline) — a push failure
  never fails the submission. The stand-alone `send/route.ts` is removed, so
  there is no extra public endpoint to authenticate.
- **Phase ordering**: Phase 3 now delivers push **infrastructure** only
  (subscribe/unsubscribe, service worker, VAPID, the `sendPush` service),
  self-testable via a manual "send test notification" admin action; the actual
  **trigger** is wired in Phase 4 where the submission controllers exist, making
  the "new item → push" flow exercisable end-to-end from Phase 4 onward.

### G7 — Draft slug uniqueness crosses module boundary 🔴

"Unique within drafts + posts" forces `DraftRepository` to query the Posts
table, coupling modules; two pending drafts can also claim the same slug and
only collide at publish. Validate slug uniqueness **at publish time**; treat
the draft slug as a candidate.

**Draft-vs-draft race** (two unpublished drafts holding the same candidate
slug) — implementers must pick and record one behavior:

- **Option A — pre-publish conflict check**: at publish time `DraftRepository`
  queries the drafts table for other `pending`/`approved` drafts with the same
  slug (in addition to the Posts check) and blocks publication with a `409`
  until the conflict is resolved (rename one candidate). Prevents the race;
  costs an extra query and an explicit resolution step.
- **Option B — accept the race (last-to-publish wins)**: only the Posts-table
  uniqueness is enforced at publish; the first draft to publish takes the slug
  and the second fails its publish on the Posts uniqueness constraint, requiring
  a **manual retry/merge** (rename + re-publish). Simpler; pushes resolution to
  publish-time failure handling.

Default recommendation: **Option A** (catch the conflict before any side effect
runs, consistent with G5's "createPost is the critical step"). Record the chosen
option here once decided.

### G8 — Mobile push platform barriers 🔴

iOS Safari only delivers Web Push when the site is installed as a PWA;
`VAPID_PUBLIC_KEY` must be client-exposed (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`); the
subscribe/permission UX flow is unspecified. All required for the "approve from
mobile" goal.

### G9 — No pagination contract 🔴

List endpoints are "filterable by status" but have no `limit/offset/cursor`.
RawItems accumulate; reuse the existing `ListQuery` pattern from Posts.

### G10 — No provenance (`reviewedBy`) 🔴

`reviewedAt`/`approvedAt` exist but not *who* acted. For a single-admin blog
this may be YAGNI — needs a conscious decision (candidate for ⚪ Accepted).

### G11 — Cover image generated at publish 🟡

The admin approves a draft before any cover image exists; generation also adds
latency to the approval action. **Confirmed**: `postContentSchema`/`postSchema`
(`src/modules/posts/domain/post.schema.ts`) currently have **no** cover field,
so spec and code disagree.

**Resolution (where the cover lives & how it links to Post)**:

- Store the cover **directly on `Post`** as an optional
  `coverImageUrl: string | null` — a URL to external object storage / CDN
  (e.g. Supabase Storage). **No separate `Media` entity** (YAGNI for a
  single-author blog).
- Generate at the **draft stage** (not at publish): the `Draft` already carries
  `coverImagePrompt`; add a `coverImageUrl: string | null` to `Draft` too. The
  Enrich step (or an admin action) generates + uploads the image, stores the
  URL on the Draft so the human reviews it, then **copies it to
  `Post.coverImageUrl` at publish** (Phase 6).

**Deferred to implementation** (out of scope for docs-only Phase 0): add the
optional `coverImageUrl` field to `postContentSchema`/`postSchema` and to the
Draft schema, with matching persistence/migration and tests — done in Phase 1
(schema + migration) and Phase 6 (generation/linking).

### G12 — "Claude Code Routine" vs Claude API ambiguity 🔴

Plan says "Claude Code Routines" but env uses `ANTHROPIC_API_KEY` (SDK). These
are different execution models (headless agent vs API call). Define which.

### G13 — Supabase migration ≠ "swap adapters" 🟢

**Resolved** by G1's decision: Postgres is used from Phase 1, so production is
the same engine; seeding becomes SQL migrations + idempotent upserts from the
start. See [`persistence.md`](persistence.md).

### G14 — Bearer token compare + rotation 🔴

Compare `ROUTINES_API_KEY` with `timingSafeEqual` (as `verifyPassword` already
does); document key rotation in the Phase 8 runbook.

### G15 — `estimatedReadingTimeMinutes` premature 🔴

Reading time derives from the Draft's content, unknowable at ideation. Consider
removing from `Proposal` (YAGNI).

### G16 — `reviewedAt` reset semantics 🔴

On `revision_requested → pending` (resubmit), is `reviewedAt` cleared? Define.

### G17 — Push payload unspecified 🔴

Payloads traverse Apple/Google push services; keep them minimal (id + type) and
have the service worker fetch details. Specify the payload contract.
