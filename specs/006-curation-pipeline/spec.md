# Feature Specification: Curation Pipeline — Phase 0

**Feature Branch**: `feature/curation-pipeline-spec`  
**Created**: 2026-06-04  
**Status**: Phase 0 (Discovery & Contracts)  
**Spec version**: 1.0.0

> Phase 0 produces **spec artefacts only** — no executable code.
> All subsequent phases will reference this document as their contract baseline.

---

## 1. Domain Entities

### 1.1 `RawItem`

Represents a piece of external content discovered by the Ingest routine
(RSS feed entry, social post, link, etc.) before any human judgement.

```typescript
{
  id: string;                       // UUID v4
  sourceType: "rss" | "twitter" | "linkedin" | "manual";
  sourceUrl: string;                // canonical URL of the original content
  title: string;
  summary: string | null;
  publishedAt: string | null;       // ISO-8601; null if unknown
  tags: string[];
  status: "new" | "queued" | "ideated" | "discarded";
  createdAt: string;                // ISO-8601
  updatedAt: string;
}
```

**Invariants**:

- `sourceUrl` must be a valid URL.
- `sourceUrl` is **unique** after canonicalization, computed by a shared
  `canonicalizeSourceUrl(raw)` helper so every implementation yields an identical
  key. Ingest writes UPSERT on the canonical value (`ON CONFLICT (source_url) DO
  NOTHING`), so re-reading the same feed is a no-op and items already
  `discarded`/`ideated` never resurface (G4). `canonicalizeSourceUrl` applies
  these steps **in order** (deterministic):
  1. Lowercase the scheme; reject anything other than `http`/`https`.
  2. IDNA/Punycode-encode the host, then lowercase it.
  3. Drop the default port (`:80` for http, `:443` for https); keep any other.
  4. Remove the fragment (`#…`).
  5. Percent-decode unreserved characters; normalize remaining percent-encoding
     to uppercase hex.
  6. Normalize the path and strip a single trailing slash (except the root `/`).
  7. Remove tracking query params (`utm_*`, `gclid`, `fbclid`, `ref`, `mc_*`);
     sort the surviving params by key (empty query → drop the `?`).
- `status` transitions: `new → queued | discarded`; `queued → ideated |
  discarded` (terminal states: `ideated`, `discarded`).
- `ideated` marks the item as **consumed** by ideation (a `Proposal` was created
  from it); the Ideate routine and ingest dedup must exclude `ideated` and
  `discarded` items so they are never reprocessed (G2).

---

### 1.2 `Proposal`

An ideation result: the Ideate routine picks queued `RawItem`s and submits
a content proposal for admin review.

```typescript
{
  id: string;                       // UUID v4
  rawItemId: string | null;         // FK → RawItem.id (null if originated manually)
  title: string;                    // proposed post title
  angle: string;                    // unique angle / hook for the post
  targetAudience: string;
  outline: string[];                // array of section headings
  status: "pending" | "approved" | "drafted" | "rejected" | "revision_requested";
  revisionNotes: string | null;     // set when status = revision_requested
  reviewedAt: string | null;        // ISO-8601; set on review, cleared on resubmit (G16)
  createdAt: string;
  updatedAt: string;
}
```

**Invariants**:

- `outline` must have ≥ 2 entries.
- `revisionNotes` required when `status = "revision_requested"`.
- **Resubmit reset (G16)**: the `resubmit` transition (`revision_requested →
  pending`) **clears** both `reviewedAt` and `revisionNotes` back to `null` — the
  prior review was addressed, so the proposal re-enters the queue as a fresh
  `pending` item. (`reviewedAt` is set again only on the next review action.)
- `drafted` marks the proposal as **consumed** by enrichment (a `Draft` was
  created from it); the Enrich routine selects `approved` proposals that are
  **not yet** `drafted`, so an approved proposal is drafted exactly once (G2).

---

### 1.3 `Draft`

An enriched, fully written post draft generated from an approved `Proposal`
by the Enrich-and-Write routine. Awaits admin approval before publishing.

```typescript
{
  id: string;                       // UUID v4
  proposalId: string;               // FK → Proposal.id
  title: string;                    // may differ from proposal title after enrichment
  slug: string;                     // kebab-case; candidate — uniqueness enforced at publish (§2.5)
  content: string;                  // Markdown body
  excerpt: string;
  tags: string[];
  category: string;
  coverImagePrompt: string | null;  // prompt for image generation in Phase 6
  status: "pending" | "edit_requested" | "approved" | "published";
  editNotes: string | null;         // set when status = edit_requested
  approvedAt: string | null;        // ISO-8601
  publishedPostId: string | null;   // FK → Post.id; set after publication
  createdAt: string;
  updatedAt: string;
}
```

**Invariants**:

- `slug` must match `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`.
- `slug` is only a **candidate** while the draft is unpublished — it does **not**
  have to be unique at draft creation (which would couple the draft repository to
  the Posts table). Uniqueness is enforced **at publish time** (§2.5, G7).
- `editNotes` required when `status = "edit_requested"`.
- **Resubmit reset (G16)**: the `resubmit` transition (`edit_requested →
  pending`) **clears** `editNotes` back to `null` — symmetric with the Proposal
  reset above.
- `publishedPostId` set only when `status = "published"`.

---

### 1.4 `PushSubscription`

Stores a Web Push subscription for the admin so push notifications can be
sent when new proposals or drafts arrive.

```typescript
{
  id: string; // UUID v4
  userId: string; // FK → User.id
  endpoint: string; // push endpoint URL (unique)
  p256dh: string; // client public key (base64url)
  auth: string; // auth secret (base64url)
  userAgent: string | null; // for display in UI
  createdAt: string;
  updatedAt: string;
}
```

**Invariants**:

- `endpoint` must be unique per user (upsert on re-registration).

---

## 2. State Machines

### 2.1 RawItem State Machine

```text
  new ──queue──► queued ──ideate──► ideated   (terminal: consumed by ideation)
   │               │
   └──discard──────┴──► discarded             (terminal)
```

**Allowed transitions**:

| From     | Event   | To          | Actor                           |
| -------- | ------- | ----------- | ------------------------------- |
| `new`    | queue   | `queued`    | Admin / ingest triage           |
| `new`    | discard | `discarded` | Admin                           |
| `queued` | ideate  | `ideated`   | System (on `Proposal` creation) |
| `queued` | discard | `discarded` | Admin                           |

`ideated` and `discarded` are terminal. The `queued → ideated` transition is a
side effect of creating a `Proposal` from the item (see §5.2) — it is **not** a
separate routine call. It must be an atomic compare-and-set so the same item is
never ideated twice; full retry idempotency is tracked in G4.

---

### 2.2 Proposal State Machine

```text
          ┌────────────────────┐
          │       pending      │◄──── created by Ideate routine
          └────────────────────┘
             │        │       │
    approve  │ reject │       │ request_revision
             ▼        ▼       ▼
       ┌──────────┐ ┌────────┐ ┌────────────────────┐
       │ approved │ │rejected│ │  revision_requested  │
       └──────────┘ └────────┘ └────────────────────┘
          │ draft    (terminal)  │
          ▼                      │ resubmit (Ideate routine submits revision)
     ┌──────────┐                ▼
     │ drafted  │          ┌──────────┐
     │(terminal)│          │ pending  │ ──── back to admin review
     └──────────┘          └──────────┘
```

**Allowed transitions**:

| From                 | Event            | To                   | Actor                        |
| -------------------- | ---------------- | -------------------- | ---------------------------- |
| `pending`            | approve          | `approved`           | Admin                        |
| `pending`            | reject           | `rejected`           | Admin                        |
| `pending`            | request_revision | `revision_requested` | Admin                        |
| `revision_requested` | resubmit         | `pending`            | Routine (via API)            |
| `approved`           | draft            | `drafted`            | System (on `Draft` creation) |

`rejected` and `drafted` are terminal. The `approved → drafted` transition is a
side effect of creating a `Draft` from the proposal (see §5.2), an atomic
compare-and-set so an approved proposal is drafted exactly once (G2); full retry
idempotency is tracked in G4.

---

### 2.3 Draft State Machine

```text
          ┌────────────────────┐
          │       pending      │◄──── created by Enrich routine
          └────────────────────┘
             │              │
     approve │              │ request_edit
             ▼              ▼
       ┌──────────┐  ┌─────────────────┐
       │ approved │  │  edit_requested  │
       └──────────┘  └─────────────────┘
             │                │
    publish  │                │ (Enrich routine submits edit)
             ▼                ▼
       ┌──────────┐      ┌──────────┐
       │published │      │ pending  │
       └──────────┘      └──────────┘
       (terminal)
```

**Allowed transitions**:

| From             | Event        | To               | Actor                                |
| ---------------- | ------------ | ---------------- | ------------------------------------ |
| `pending`        | approve      | `approved`       | Admin                                |
| `pending`        | request_edit | `edit_requested` | Admin                                |
| `edit_requested` | resubmit     | `pending`        | Routine (via API)                    |
| `approved`       | publish      | `published`      | System (auto on approval in Phase 6) |

`published` is a terminal state.

---

### 2.4 Transition Enforcement (state guard) — G3

The tables in §2.1–§2.3 are not just documentation: they are the single source
of truth for a **state-guard domain service**, the **only** code path allowed to
change an entity's `status`. This prevents illegal jumps (e.g. `published →
pending`) that a raw `update(id, { status })` would permit.

**Location**: `src/modules/curation/domain/transitions.ts` (pure, no I/O).

**Contract**:

```typescript
// Mirrors the §2.1–§2.3 transition tables. The ONLY declaration of legal moves.
const TRANSITIONS = {
  rawItem: {
    new: { queue: "queued", discard: "discarded" },
    queued: { ideate: "ideated", discard: "discarded" },
  },
  proposal: {
    pending: {
      approve: "approved",
      reject: "rejected",
      request_revision: "revision_requested",
    },
    revision_requested: { resubmit: "pending" },
    approved: { draft: "drafted" },
  },
  draft: {
    pending: { approve: "approved", request_edit: "edit_requested" },
    edit_requested: { resubmit: "pending" },
    approved: { publish: "published" },
  },
} as const;

// All types are DERIVED from TRANSITIONS, so the table stays the single source
// of truth and invalid transitions are rejected at compile time.
type Transitions = typeof TRANSITIONS;
type Entity = keyof Transitions; // "rawItem" | "proposal" | "draft"
type StateOf<E extends Entity> = keyof Transitions[E]; // states that have outgoing moves
type AllowedEventsFor<
  E extends Entity,
  From extends StateOf<E>,
> = keyof Transitions[E][From];
type NextStateFor<
  E extends Entity,
  From extends StateOf<E>,
  Ev extends AllowedEventsFor<E, From>,
> = Transitions[E][From][Ev];

// Pure. Returns the specific next state; an illegal (from, event) pair fails to
// type-check, and at runtime throws IllegalTransitionError.
function nextState<
  E extends Entity,
  From extends StateOf<E>,
  Ev extends AllowedEventsFor<E, From>,
>(entity: E, from: From, event: Ev): NextStateFor<E, From, Ev>;
```

**Enforcement rules**:

- Every status-changing write — admin Server Actions (`approveProposal`,
  `rejectProposal`, `requestRevision`, `approveDraft`, `requestDraftEdit`),
  routine endpoints (`resubmit`, and the G2 consume side effects `ideate` /
  `draft`), and `publishDraft` — computes its target **only** via `nextState`.
- Repositories **never** accept an externally supplied `status`; they expose
  intent-named transition methods, not a generic status setter.
- An illegal `(from, event)` pair throws `IllegalTransitionError`, mapped to HTTP
  `409` (consistent with the §5.2 consume side effects).
- The persistence update is a **compare-and-set on the current `from` value**
  (optimistic concurrency), so two concurrent writers cannot both apply a
  transition — this backs the atomic "claim" used by G2 and ties into G4.

---

### 2.5 Publication semantics (Draft → published) — G5

`publishDraft(id)` performs one critical step plus external side effects that
must never leave the system in an undefined state on partial failure (e.g. Post
created but LinkedIn cross-post fails). Publication is therefore split:

**Critical core — single DB transaction, all-or-nothing:**

1. **Slug uniqueness check (G7, Option A)**: within the transaction, verify the
   draft's candidate `slug` is not already used by a published `Post` **nor** by
   any other `pending`/`approved` `Draft`. On conflict, abort with `409` before
   any side effect (the slug must be renamed). This is where slug uniqueness is
   enforced — never at draft creation.
2. `createPost(...)` via the existing `PostRepository` port.
3. Transition the Draft `approved → published` (via §2.4 `nextState`,
   compare-and-set) and set `publishedPostId` to the new Post's id.

Both commit in one transaction: if either fails it rolls back — no Post is left
behind, the Draft stays `approved`, and the action is safely retryable. The
compare-and-set also makes publish **idempotent**: a second publish finds the
Draft no longer `approved` and returns `409` (§2.4).

**Best-effort side effects — after the transaction commits:**

- Cover-image generation (when not already produced at the draft stage — see
  G11) and the LinkedIn cross-post run as **post-commit, retryable** jobs, each
  **keyed by the Post id** so retries never duplicate (e.g. one LinkedIn post per
  Post).
- They **never revert** the publication. A failure is logged and surfaced in the
  admin UI for manual retry; the Post stays published.

Only the critical transaction gates the `published` state; external integrations
degrade gracefully.

---

## 3. Security Model

Two distinct authentication boundaries exist in this system.

### 3.1 Admin Session (Cookie-based JWT)

- **Clients**: Human admin via browser.
- **Mechanism**: httpOnly cookie containing a signed JWT (`jose` HS256).
- **Secret**: `AUTH_SECRET` env var.
- **Protected resources**: All `/admin/*` routes (enforced by `proxy.ts` matcher),
  all admin Server Actions.
- **Existing implementation**: `src/modules/auth/services/session.ts`.

### 3.2 Routine Bearer Token

- **Clients**: Claude Code Routines (automated scripts, server-to-server).
- **Mechanism**: `Authorization: Bearer <ROUTINES_API_KEY>` header on every request.
- **Secret**: `ROUTINES_API_KEY` env var (high-entropy random string, ≥ 32 chars).
- **Protected resources**: All `/api/routines/*` endpoints.
- **Implementation (Phase 4)**: `requireBearerToken()` guard function in
  `src/modules/auth/services/session.ts` or a dedicated `routine-auth.ts`. The
  token comparison **must be constant-time** via `timingSafeEqual` (as
  `verifyPassword` already does — `src/modules/auth/services/password.ts`), never
  a plain `===`, to avoid timing side-channels (G14). Compare fixed-length
  buffers (e.g. hash both sides) so length itself doesn't leak.
- **Rotation (G14)**: `ROUTINES_API_KEY` rotation is documented in the Phase 8
  runbook — rotate the env var, redeploy, then update each routine's secret.

### 3.3 Web Push VAPID

- **Mechanism**: VAPID keypair signs every push message.
- **Secret**: only `VAPID_PRIVATE_KEY` is secret (server-only). The public key is
  **client-exposed** as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the browser needs it to
  subscribe); `VAPID_SUBJECT` is a contact URI (G8).
- **Scope**: Push notifications sent only to subscriptions belonging to admin users.

### 3.4 Security Boundaries Summary

```text
Browser (admin)
  │  httpOnly cookie JWT
  ▼
/admin/* pages + Server Actions ──── AUTH_SECRET (cookie verify)
                                          │
                                          ▼
                                   PostRepository
                                   CurationRepository

Claude Code Routines
  │  Authorization: Bearer <ROUTINES_API_KEY>
  ▼
/api/routines/* endpoints ────────── ROUTINES_API_KEY (header verify)
                                          │
                                          ▼
                                   RawItemRepository
                                   ProposalRepository
                                   DraftRepository

Push service (server-only)
  │  VAPID keypair
  ▼
Browser Push API (endpoint in PushSubscription)
```

---

## 4. Environment Variables

### 4.1 Existing (Phases 0–4 inherited)

| Variable              | Required | Description                                 |
| --------------------- | -------- | ------------------------------------------- |
| `AUTH_SECRET`         | Yes      | JWT signing secret (≥ 32 chars random)      |
| `AUTH_ADMIN_EMAIL`    | No       | Seed admin email (default `admin@blog.dev`) |
| `AUTH_ADMIN_PASSWORD` | No       | Seed admin password (default `admin123`)    |
| `AUTH_ADMIN_NAME`     | No       | Seed admin display name                     |

### 4.2 Phase 4 — Routine Endpoints

| Variable           | Required | Description                                       |
| ------------------ | -------- | ------------------------------------------------- |
| `ROUTINES_API_KEY` | Yes      | Bearer token for Routine → API calls (≥ 32 chars) |

### 4.3 Phase 3 — Web Push

| Variable                       | Required | Description                                                                               |
| ------------------------------ | -------- | ----------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Yes      | VAPID public key (base64url). **Client-exposed** — the browser needs it to subscribe (G8) |
| `VAPID_PRIVATE_KEY`            | Yes      | VAPID private key (base64url, **server-only, never expose to client**)                    |
| `VAPID_SUBJECT`                | Yes      | Contact URI, e.g. `mailto:admin@blog.dev`                                                 |

### 4.4 Phase 5 — Routines

The Ideate/Enrich routines call Claude through the Claude Agent SDK, which
authenticates from the ambient env — set **one** of the credential vars below.
(Updated 2026-06-25: the SDK replaced the raw Messages API, so a subscription
token now works in place of a pay-per-use key.)

| Variable                  | Required | Description                                                                       |
| ------------------------- | -------- | --------------------------------------------------------------------------------- |
| `CLAUDE_CODE_OAUTH_TOKEN` | One of   | Claude Pro/Max subscription token (`claude setup-token`) — no pay-per-use credits |
| `ANTHROPIC_API_KEY`       | One of   | Pay-per-use Claude API key (alternative to the subscription token)                |
| `ROUTINES_BASE_URL`       | Yes      | Base URL of the Next.js app for routine → API calls                               |

### 4.5 Phase 6 — Auto-publish

| Variable                | Required    | Description                    |
| ----------------------- | ----------- | ------------------------------ |
| `LINKEDIN_ACCESS_TOKEN` | Conditional | LinkedIn API for cross-posting |

Cover images need **no** variable: they are generated from the draft's
`coverImagePrompt` via Pollinations.ai, a keyless text-to-image service (updated
2026-06-25, replacing the original OpenAI/DALL-E integration).

### 4.6 Persistence (Phase 1 local + Phase 7 production)

PostgreSQL is used from Phase 1 — Docker locally, Supabase in production —
reached through a single Postgres connection. See [`persistence.md`](persistence.md).
Final values are defined later by the owner; the variable names below
(`DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`,
`DIRECT_URL`) are the recommended conventions.

| Variable            | Required | Description                                                                                                     |
| ------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Yes      | Postgres connection string. Local: Docker Postgres. Prod: Supabase **pooled** URL (transaction mode, port 6543) |
| `POSTGRES_USER`     | Local    | docker-compose Postgres user                                                                                    |
| `POSTGRES_PASSWORD` | Local    | docker-compose Postgres password                                                                                |
| `POSTGRES_DB`       | Local    | docker-compose database name                                                                                    |
| `DIRECT_URL`        | Prod     | Supabase **direct** connection (port 5432) for running migrations                                               |

> `SUPABASE_ANON_KEY` is **not** required: persistence uses the Postgres wire
> protocol (Drizzle + postgres.js), not the Supabase JS/PostgREST SDK.

All variables must be added to `.env.example` with placeholder values before
their respective phases land in `main`.

---

## 5. OpenAPI Contracts

> Full OpenAPI spec will be auto-generated via `@asteasolutions/zod-to-openapi`
> from zod schemas in Phase 1. The contracts below define the surface area;
> exact request/response bodies will be typed by zod schemas.

**Pagination & filtering (G9)** — every `list` endpoint below shares one query
contract, reusing the existing `listPostsQuerySchema` pattern
(`src/modules/posts/domain/post.schema.ts`):

| Param    | Rule                                          | Default    |
| -------- | --------------------------------------------- | ---------- |
| `status` | filter by the entity's status enum (optional) | none (all) |
| `limit`  | positive int, **max 100**                     | `20`       |
| `offset` | non-negative int                              | `0`        |

Offset-based pagination (not cursor) — consistent with Posts and sufficient for
admin lists. Responses are enveloped: `{ items: T[], total, limit, offset }` so
the admin UI can render page counts. A shared `listQuerySchema` lives in the
curation module and is the single source for all three list routes.

### 5.1 Admin Routes (requires admin session cookie)

```text
GET    /api/admin/curation/raw-items             list RawItems (filterable by status)
GET    /api/admin/curation/raw-items/{id}        get RawItem by id

GET    /api/admin/curation/proposals             list Proposals (filterable by status)
GET    /api/admin/curation/proposals/{id}        get Proposal
PATCH  /api/admin/curation/proposals/{id}        update status (approve/reject/revision)

GET    /api/admin/curation/drafts                list Drafts (filterable by status)
GET    /api/admin/curation/drafts/{id}           get Draft
PATCH  /api/admin/curation/drafts/{id}           update status (approve/edit_requested)
POST   /api/admin/curation/drafts/{id}/publish   trigger publication (Phase 6)
```

### 5.2 Routine Routes (requires Bearer token)

```text
POST   /api/routines/raw-items                   ingest new raw item(s)
POST   /api/routines/proposals                   submit ideation proposal
PATCH  /api/routines/proposals/{id}/resubmit     re-submit after revision request
POST   /api/routines/drafts                      submit enriched draft
PATCH  /api/routines/drafts/{id}/resubmit        re-submit after edit request
```

**Consumption side effects (G2)** — atomic within the same request:

- `POST /api/routines/proposals` with a `rawItemId` transitions that `RawItem`
  `queued → ideated`. The call is rejected (`409`) if the item is not `queued`.
- `POST /api/routines/drafts` transitions the parent `Proposal` `approved →
  drafted`. The call is rejected (`409`) if the proposal is not `approved`.

**Idempotency & deduplication (G4)** — scheduled routines run repeatedly and the
cron layer may re-deliver a request, so writes must be safe to repeat:

- **Content dedup**: `POST /api/routines/raw-items` upserts on the canonical
  `sourceUrl` (`ON CONFLICT DO NOTHING`); re-ingesting a known URL is a no-op and
  never resurrects `discarded`/`ideated` items (see §1.1).
- **Request idempotency**: every routine `POST` requires an `Idempotency-Key`
  header (a client-generated UUID per logical operation). The `idempotency_keys`
  infrastructure table (not a domain entity) stores, per key: a deterministic
  **request fingerprint** = `SHA-256(method + route + canonicalized payload +
  auth scope)`, plus the original response (status + body), for a retention
  window. On a `POST` carrying an already-seen key:
  - **fingerprint matches** → replay the stored response (same status + body)
    **without re-applying** any side effect (true retry → returns the first
    result, e.g. the original `201`, instead of creating a duplicate);
  - **fingerprint differs** → reject with `409 Conflict` (the key was reused for
    a different request) and apply **no** side effect.
- This is distinct from the G2 consume `409`: a _different_ request targeting an
  already-consumed parent (new key, stale `from`) still gets the compare-and-set
  `409` from §2.4.

**Notification side effect (G6)** — on a successful `POST /api/routines/proposals`
or `POST /api/routines/drafts`, the controller invokes the in-process
`sendPush()` service (§5.3) to notify the admin. It is **best-effort and
post-commit** (G5 §2.5 discipline): a push failure never fails the submission,
and there is **no** public `send` endpoint — dispatch is an internal call, so it
needs no separate auth surface.

### 5.3 Web Push Routes (requires admin session cookie)

```text
POST   /api/push/subscribe                       save PushSubscription for current user
DELETE /api/push/unsubscribe                     remove PushSubscription for current user
```

**Push payload contract (G17)** — payloads traverse third-party push services
(Apple/Google), so they carry **no post content**, only what's needed to route
the click:

```typescript
{
  type: "proposal_pending" | "draft_pending"; // what awaits review
  entityId: string; // Proposal.id | Draft.id
  url: string; // deep link to the admin review page
}
```

The service worker shows a generic notification ("New proposal to review") and,
on click, opens `url`; the admin page then fetches full detail through the
authenticated API. No titles, excerpts, or secrets leave the server in the push
body.

### 5.4 Common Response Envelope

All endpoints follow the existing `ApiResult<T>` discriminated union:

```typescript
// success
{ success: true;  data: T }

// error
{ success: false; error: string; issues?: ZodIssue[] }
```

HTTP status codes:

- `200` — successful read/update
- `201` — successful create
- `400` — validation error (includes `issues`)
- `401` — missing or invalid auth
- `403` — authenticated but insufficient role
- `404` — entity not found
- `409` — conflict (e.g. duplicate slug)

---

## 6. Acceptance Criteria (Phase 0)

Phase 0 is complete when:

- [x] `specs/006-curation-pipeline/plan.md` committed to `main`
- [x] `specs/006-curation-pipeline/spec.md` committed to `main`
- [x] PR reviewed and merged (#57)

No tests, no implementation code, no migrations land in this phase.
