# Curation Pipeline — Gaps & Roadmap to the Automated Goal

**Created**: 2026-06-14
**Status**: review of the implemented pipeline against the end goal

## Progress

- ✅ **Phase A** — `new → queued` auto-queue (ingested items now feed ideate).
- ✅ **Phase B** — daily scheduler (`routines-daily.yml`, cron `0 8 * * *`).
- ✅ **Phase C** — trend detection (`selectTrending`: recurring topics + recency).
- 🟡 **Phase D** — multi-source ingestion: source abstraction (`ItemSource`)
  landed; **dev.to** and **Hacker News** (Algolia API: front page + topic
  searches) added behind it. Reddit / GitHub Trending / X to follow.
- ✅ **Phase F** — cost guardrails (per-run token budget + configurable item
  caps); `pino` JSON logging on routine runs and push delivery; consecutive-
  failure alerting (push to admin) on the daily routines. Only a metrics
  dashboard remains (tracked as Minor).
- ✅ **Phase E** — actionable notifications: one-tap **Approve/Reject** buttons
  and a **deep-link** to the review screen (service worker → admin action
  endpoint, reusing the session cookie), plus a **Telegram fallback** that
  delivers the same notification when Web Push reaches no device (unconfigured,
  no subscriptions, or every send failed).
- 🟡 **Phase G** — production hardening. Started: `/api/healthcheck` is now a
  readiness probe (verifies DB reachability with `select 1`, returns 503
  `degraded` when down); baseline **security headers** (HSTS, `X-Frame-Options`,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) are applied
  to every route via `next.config`; **boot-time env validation** (`instrumentation.ts`)
  fail-fasts in production when a required var (`AUTH_SECRET`, `DATABASE_URL`,
  `ROUTINES_API_KEY`) is missing. Still pending: provision Supabase, rotate keys,
  and run the full E2E cycle against the deployed environment (operational).
- ✅ **Phase H** — conformity & standardization: the real folder/module layout
  is documented in `AGENTS.md` (top-level `routines/` and the `src/lib` vs
  `src/modules` boundary justified), a "Definition of Done" in `CONTRIBUTING.md`
  requires docs updated in the same PR, and a PR template enforces it.

## Audit (2026-06-25)

A full review (structure, performance, security, quality, business rules,
idempotency/resilience/scalability) found the pipeline solid. Changes made:

- **LLM backend** — Ideate/Enrich now call Claude **only** through the Claude
  Agent SDK (subscription `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`); the
  raw Messages API path and the `@anthropic-ai/sdk` dependency were removed.
- **Cover images** — generated via keyless **Pollinations.ai**, replacing the
  paid OpenAI/DALL-E integration (`OPENAI_*` vars and the `openai` dep removed).
- **Idempotency retention (scalability + resilience)** — the `idempotency_keys`
  ledger had no pruning (unbounded growth, and a crashed handler could leave a
  key `pending` forever). Added `IdempotencyStore.prune(olderThan)` and a
  best-effort `pruneExpiredIdempotencyKeys()` (7-day window) wired into the
  daily `POST /api/routines/runs` report. Safe because the domain compare-and-set
  (§2.4) rejects any post-window re-delivery with 409.
- **Publish slug race (resilience)** — `findBySlug` and the Post insert are not
  atomic across concurrent publishers, so a lost race hit the `posts.slug` UNIQUE
  constraint and surfaced as a 500. `publishDraft` now maps that `23505` to the
  same `slug_taken` outcome as the pre-check (`isUniqueViolation` in
  `src/modules/shared/database/db-errors.ts`); other errors still propagate.

The remaining recommendations are tracked under **Minor** below as future
improvements.

The end goal: **daily and automatically** discover technical IT content from
relevant sources (blogs, news, Twitter/X, etc.), surface the **biggest trends**,
generate a blog-post draft, **notify the owner on mobile**, and wait for the
owner's review/authorization before publishing.

This document reviews what is built (Phases 0–6, plus partial 7–8 in `plan.md`),
identifies the gaps that still block the end goal, and proposes a phased plan to
close them. It complements `plan.md` (the original 8-phase roadmap) and `gaps.md`
(the Phase-0 architectural review).

## What is built (and solid)

- **Curation domain** — RawItem / Proposal / Draft / PushSubscription with state
  machines and compare-and-set transitions; Postgres + in-memory adapters behind
  async ports; idempotency (`Idempotency-Key` + content dedup on canonical URL).
- **Routine scripts** — `ingest` (RSS), `ideate` (Claude), `enrich` (Claude) as
  injectable, unit-tested `tsx` scripts that POST to the Bearer endpoints.
- **Bearer endpoints** — `/api/routines/*` for ingest/list/submit, idempotent.
- **Admin UI** — `/admin/curation` approve / reject / request-revision / publish.
- **Web Push** — VAPID sender, `manifest.webmanifest`, `sw.js`, subscribe routes;
  `notifyNewSubmission` fires on new proposal/draft and on publish.
- **Auto-publish** — atomic `createPost` + draft transition; best-effort cover
  image (Pollinations.ai, keyless) and LinkedIn cross-post.
- **Quality** — ~539 unit tests (≥90% coverage), E2E publish flow, runbook.

## Gaps (by severity)

### Critical — block the "automated daily" goal

1. **No scheduler.** The routines exist only as manual `pnpm tsx` scripts; no
   cron / GitHub Actions workflow runs them. Nothing happens automatically.
2. **Broken pipeline link `new → queued`.** `ingest` creates RawItems as `new`;
   `ideate` reads `?status=queued`. The repository has `queue(id)` but **nothing
   calls it** (no triage UI, no auto-queue), so `ideate` always finds an empty
   queue even when ingest succeeds.
3. **No trend detection.** "Surface the biggest trends" is unmet: ingest stores
   every RSS item and ideate takes the *first N* (`slice(0, limit)`) — no scoring
   by recency / cross-source frequency / engagement, and no multi-day topic
   aggregation.
4. **Sources still partial.** RSS, **dev.to**, and **Hacker News** are covered
   behind the `ItemSource` interface. Reddit, GitHub Trending, and X/Twitter
   remain to be added.

### Important

1. **Production DB not provisioned** (Supabase / Phase 7). Operational; runbook
   documents the steps.
2. ~~**No structured observability**~~ Landed (Phase F): `pino` JSON logging on
   routine runs and push delivery, plus consecutive-failure alerting that pushes
   the admin when a routine fails N times in a row. Only a metrics dashboard
   remains (Minor).
3. ~~**No LLM cost guardrails.**~~ Landed (Phase F): per-run token budget and a
   configurable item cap on Claude/OpenAI calls.
4. ~~**Notification is not actionable on mobile.**~~ Landed (Phase E): the push
   renders **Approve/Reject** action buttons and a **deep-link** to the review
   screen (service worker POSTs to `/api/curation/notifications/action`,
   authorized by the admin session cookie), and a **Telegram fallback** delivers
   the same notification when Web Push reaches no device.
5. ~~**Documentation drifts from the code.**~~ Landed (Phase H): `AGENTS.md` now
   documents the real folder/module layout and the `src/lib` vs `src/modules`
   boundary, deliberate choices (top-level `routines/`) are surfaced there, and a
   "Definition of Done" + PR template require docs to be updated per feature.

### Minor

- Trend dedup is by URL only (no tracking of a topic trending across days).
- A cover image is orphaned (not deleted) when a publication is rolled back.
- No metrics/analytics dashboard.

### Future improvements (audit 2026-06-25, low priority)

- **Rate limiting on the public/routine endpoints.** Today mitigated by the
  Bearer guard + request idempotency on `/api/routines/*` and a read-only public
  API; admin login is already throttled (`authenticateWithThrottle`). Add a
  shared limiter only if abuse/load becomes a real concern.
- **Reclaim the orphaned cover image** (the Minor item above): when a publication
  rolls back after the post-commit cover step, the generated image URL is left
  dangling. With the keyless Pollinations URL there is nothing to delete (no
  stored asset), so this is now effectively moot unless cover images move to a
  blob store — revisit then.

## Phased plan to close the gaps

Ordered by dependency. Phase A unblocks the pipeline; without it nothing
downstream produces output, even when run by hand.

### Phase A — Close the `new → queued` link (critical, prerequisite)

Auto-queue discovered items so `ideate` has input. The routine is an authorized
triage actor (`plan.md` state-machine table). Keep human judgment at the
proposal/draft stage, not the raw-item stage. Acceptance: an ingested item
becomes `queued` and `ideate` produces a proposal from it.

### Phase B — Daily scheduler (critical)

A GitHub Actions `schedule: cron` (or external scheduler) that runs
`ingest → ideate → enrich` in sequence with the required secrets. Exit codes
already surface failures. Acceptance: the cycle runs unattended each day and the
owner is notified by push.

### Phase C — Trend detection (critical — the "biggest trends")

A scoring/ranking step: normalize signals (recency, number of sources covering a
topic, engagement when available), group by topic, and have `ideate` select the
**top-N by score** rather than the first N. Persist the score on the RawItem.
Acceptance: proposals come from real trends, not arrival order.

### Phase D — Multi-source ingestion (important)

Add sources behind the same injectable fetcher interface as `rss-source`. Landed:
**dev.to** and **Hacker News** (Algolia API — front page + optional topic
searches). Still to add: Reddit, GitHub Trending, and X/Twitter (if API access
exists). Each maps to `createRawItemSchema` with its `sourceType`.

### Phase E — Actionable notifications + fallback (important)

**Status: landed.** Notification action buttons (Approve / Reject via
`notificationclick` in `sw.js` → `/api/curation/notifications/action`, which
reuses the admin session cookie and the existing approve/reject controllers) and
a deep-link to the per-item review screen are in place. The note-bearing
transitions (revision/edit requests) deliberately stay in the admin UI. A
**Telegram fallback** (`telegram.service.ts`, gated on `TELEGRAM_BOT_TOKEN` /
`TELEGRAM_CHAT_ID`) delivers the same notification when Web Push reaches no
device — VAPID unconfigured, no subscriptions, or every send failed — so a solo
admin without a registered device is still notified. Best-effort and
never-throws, matching the Web Push path (G6).

### Phase F — Cost guardrails + observability (important)

`pino` JSON logging on routine runs and push delivery; per-run token/cost ceiling
and a daily item cap; alert on consecutive failures.

### Phase G — Production (Supabase) + hardening (important)

**Status: started.** `/api/healthcheck` is now a readiness probe — it verifies
database reachability (`select 1` in Postgres mode; no-op for the in-memory
adapter) and returns 503 `degraded` when the DB is unreachable, so a deployed
instance that booted but can't serve data is distinguishable from a healthy one
(`checkDatabase()` in `src/modules/shared/database/health.ts`, never-throws).

Baseline **security headers** are applied to every route from `next.config`
(`securityHeaders` in `src/modules/shared/http/security-headers.ts`): HSTS,
`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
and a restrictive `Permissions-Policy`. A full Content-Security-Policy is
deliberately left out (needs per-app tuning; a wrong one breaks the page).

Boot-time **environment validation** runs from `src/instrumentation.ts`: in
production it asserts the required vars are set (`AUTH_SECRET`, `DATABASE_URL`,
`ROUTINES_API_KEY`; via `assertRequiredEnv()` in
`src/modules/shared/config/env.ts`) and fail-fasts on the missing set, so a
misconfigured deploy is caught at startup instead of on the first request.
Best-effort integrations (VAPID, Telegram, LinkedIn) are excluded — they
degrade gracefully. In dev/test it is a no-op.

Still pending (operational, owner-driven): provision Supabase (per `docs/PRODUCTION_RUNBOOK.md`),
rotate keys, smoke-test, and run the full E2E cycle against the deployed
environment.

### Phase H — Conformity & standardization (important)

**Status: landed.** The structure audit found no genuine drift to relocate
(top-level `routines/` and the thin `src/lib` adapter layer are deliberate); the
layout and the `src/lib` vs `src/modules` boundary are now documented in
`AGENTS.md`, and the Definition of Done + PR template keep docs in lockstep.

Keep the codebase and its documentation in lockstep as the project evolves — the
gaps that have crept in are organizational, not functional.

- **Structure audit.** Reconcile the actual tree against `plan.md`: confirm and
  document the deliberate choices (top-level `routines/` is intentional —
  standalone `tsx` scripts, per `plan.md` Phase 6 and the 2026-06-07 decision)
  and relocate anything that genuinely drifted. Clarify the `src/lib` vs
  `src/modules` boundary so new code has one obvious home.
- **Living documentation.** Document the real module/folder layout and the
  package-manager / testing conventions in `AGENTS.md`, and update the relevant
  spec under `specs/…`, `plan.md`, and this roadmap as part of each feature
  instead of retroactively.
- **Definition of Done.** Add "docs updated (structure, roadmap, decisions log)"
  to the merge checklist so documentation drift is caught in review, not later.
- **Optional guardrail.** A lightweight CI/lint step or PR-template item that
  flags structural or documentation divergence.

Acceptance: `AGENTS.md` describes the real structure, the tree matches a
documented layout (deviations justified), and the doc-update step is part of the
DoD.
