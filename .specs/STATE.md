# STATE

## Decisions

### AD-001

- **Decision**: Production Postgres client stays `postgres(url, { max: 1, prepare: false })` regardless of connection target.
- **Reason**: This is the correct config for Supabase's transaction-mode pooler (Supavisor, port 6543) — that pooler doesn't support prepared statements, and `max: 1` per serverless invocation is the recommended pattern for Vercel (many short-lived, stateless connections). It also happens to be safe for a direct connection.
- **Trade-off**: None inside the code — the only variable is which host/port the connection string points to (an env var, not code).
- **Scope**: `src/modules/shared/database/client.ts` and any future DB client changes.
- **Date**: 2026-07-03
- **Status**: superseded by AD-006 (2026-07-05) — the `postgres.js` + transaction-pooler combination corrupted data and hung connections in production.

### AD-002

- **Decision**: Roll out CSP as `Content-Security-Policy-Report-Only` first (static policy, no nonce), with a `/api/csp-report` collector, before ever promoting to enforcing `Content-Security-Policy`.
- **Reason**: A nonce would force dynamic rendering on every page and conflict with the ISR work (Fase 10, home/post caching). Enforcing without first collecting real violation data risks breaking the app in production (Next App Router's inline hydration `<script>` needs `script-src` allowances that aren't safe to guess blind).
- **Trade-off**: CSP provides no real protection until promoted — it's observability-only during this phase.
- **Scope**: `src/modules/shared/http/security-headers.ts`, `src/app/api/csp-report/route.ts`, and the eventual enforce-mode follow-up.
- **Date**: 2026-07-03
- **Status**: active

### AD-003

- **Decision**: Side-effect retry (cover-image regeneration, LinkedIn cross-post) after a publish failure is minimal scope: DB columns as idempotency guards (`coverImageUrl`, `linkedinCrossPostedAt`) + a manual "Retry side-effects" button in the admin. No automatic retry queue/backoff.
- **Reason**: User's explicit call — automatic retry infrastructure wasn't worth the complexity for a low-volume personal blog; a human in the loop (the admin) is an acceptable failure-recovery path.
- **Trade-off**: A failed side-effect stays failed until someone notices it in the admin queue and clicks retry.
- **Scope**: `src/modules/curation/services/publish-side-effects.ts`, `linkedin.service.ts`, `cover-image.service.ts`, admin curation queue UI.
- **Date**: 2026-07-03
- **Status**: active

### AD-004

- **Decision**: The Fase 13 production `DATABASE_URL` swap (direct connection → Supabase transaction pooler, port 6543) is a manual, out-of-repo action — never typed into chat or edited via any automated tool here.
- **Reason**: The value is a secret; no Vercel MCP tool was wired into this session to edit env vars safely, and pasting secrets into chat is a standing rule regardless.
- **Trade-off**: This step can silently stay undone with nothing in CI to catch it — must be tracked as a manual checklist item, not assumed complete.
- **Scope**: Vercel Project Settings → Environment Variables (Production `DATABASE_URL`), and the local `.env.production` (gitignored) mirror.
- **Date**: 2026-07-04
- **Status**: active — execution done. User confirmed on 2026-07-04 that the production `DATABASE_URL` swap was performed. Not independently verified from this session (no Vercel/production access here) — if `/api/healthcheck` (Bearer-authed) hasn't been checked yet, that's the one remaining confirmation step.

### AD-005

- **Decision**: Not a decision — a logged incident. Documented here (not just as GitHub issue #144) because it changes what future sessions should assume about the automated pipeline.
- **Reason**: `ROUTINES_BASE_URL` (`blog.kalleopinheiro.dev`) has not resolved DNS since at least 2026-07-03 — confirmed via 3 failed workflow runs (`28654920532`, `28702862690`, a manual dispatch `28711590127`) all failing at the Ingest step with `getaddrinfo ENOTFOUND blog.kalleopinheiro.dev`, and independently via `getent hosts` returning nothing. The Vercel default domain resolves but is behind Deployment Protection/SSO (302 to `vercel.com/sso-api`), so swapping the secret to it isn't a drop-in fix without also handling that.
- **Trade-off**: Until fixed (Vercel dashboard / DNS registrar, outside this repo), `ingest`/`ideate`/`enrich` produce nothing in production — don't assume the curation pipeline has fresh RawItems/Proposals/Drafts.
- **Scope**: `.github/workflows/routines-daily.yml`, the `ROUTINES_BASE_URL` repo secret, and any session reasoning about "has the pipeline run recently".
- **Date**: 2026-07-04
- **Status**: active — tracked in [GitHub issue #144](https://github.com/KalleoPinheiro/blog.kalleopinheiro.dev/issues/144), unresolved.

### AD-006

- **Decision**: Replace the `postgres.js` driver with `pg` (node-postgres) — `drizzle-orm/node-postgres` over a `Pool` (`max: 5`, `connectionTimeoutMillis: 10s`, `query_timeout: 15s`, `keepAlive`, `allowExitOnIdle`, plus a `pool.on("error", …)` handler). Supersedes AD-001. The runtime `DATABASE_URL` stays on the transaction pooler (port 6543); migrations stay on the direct connection. `statement_timeout` is deliberately not set on the pool — a CodeRabbit review on PR #147 caught that `pg` sends it as a startup-packet GUC, which Supavisor transaction mode doesn't reliably preserve across backend reassignment; `query_timeout` is enforced client-side and covers the same "fail fast" need without relying on the pooler. The same review also caught a missing `pool.on("error", …)` handler — without it, an idle connection dropped by the backend (network blip, Supavisor recycling a socket) is an unhandled EventEmitter error that crashes the process.
- **Reason**: Root cause of the 2026-07-05 production incident (`/admin/curation` crash + phantom "Missing createdAt/updatedAt" warnings + `/login` 504 after 300s). `postgres.js` pipelines concurrent queries over a single connection (`max: 1`), and Supavisor transaction mode mishandles that pipelining — responses get cross-wired between queries or never arrive ([porsager/postgres#970](https://github.com/porsager/postgres/issues/970)). Because Drizzle's postgres-js session maps rows **positionally** (`.values()`), a cross-wired response silently corrupted entities: `posts.date` (text, index 5) landed in `rawItems.publishedAt` (index 5) → `TypeError: publishedAt.toISOString is not a function`; shorter `raw_items` rows mapped into `posts`/`proposals`/`drafts` left trailing `createdAt`/`updatedAt` fields `undefined` → the "Missing …" warnings. The hung-pool variant of the same bug explains the 300s `/login` hang (Vercel kills the function; Postgres logs `statement timeout` + `broken pipe`). The curation page fires 4 queries in `Promise.all`, which is what triggered pipelining. PR #146 (timestamp fallback) was a band-aid over this corruption and was reverted in the same change.
- **Trade-off**: `pg` opens up to 5 real connections per warm instance instead of 1 (still far below Supavisor's pool limits for this app's traffic). Client-side `query_timeout` of 15s means a legitimately slow query now errors instead of waiting — acceptable: nothing in this app should take 15s.
- **Scope**: `src/modules/shared/database/client.ts`, `scripts/db-seed.ts`, `package.json` (`postgres` → `pg` + `@types/pg`), persistence.md §4/§8.
- **Date**: 2026-07-05
- **Status**: active

## Handoff

- **Feature**: `docs/HARDENING_PLAN.md` (13-phase hardening plan; tracked here retroactively — `.specs/` didn't exist while it was executed)
- **Phase / Task**: All 13 code phases done and merged to `main`. Fase 13's manual infra step (DB pooler swap) reported done by the user; only the CSP enforce promotion remains open.
- **Completed**: Fases 1–13 (code side) — see verification log below. Fase 13's production `DATABASE_URL` swap confirmed done by the user on 2026-07-04 (not independently re-verified from this session).
- **In-progress**: none (no open branch, no uncommitted code for this plan).
- **Next step**: Confirm `/api/healthcheck` (with `Authorization: Bearer $ROUTINES_API_KEY`) reports `database: ok` against the new pooler connection, if not already checked. Then, once in production, watch `/api/csp-report` logs for a period before ever promoting the CSP header from Report-Only to enforcing (see AD-002) — no fixed schedule, a judgment call once zero real violations are observed. This is the only item left on the whole plan.
- **Blockers**: The CSP promotion needs live production traffic data that doesn't exist yet (or hasn't been reviewed).
- **Uncommitted files**: none.
- **Branch**: `main`

### Verification log (2026-07-04)

Spot-checked every phase against actual `main`, not the plan doc's prose:

| Fase | Claim                                                                      | File(s) checked                                                                | Result                           |
| ---- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------- |
| 1    | Shared `runPublishSideEffects` used by both admin action and routine route | `publish-side-effects.ts`, `publish-draft/route.ts`, `curation.actions.ts`     | confirmed                        |
| 2    | ingest+queue transactional                                                 | `curation.controller.ts` (`CurationTransactionRunner`)                         | confirmed                        |
| 3    | `discardRawItem` wired end-to-end                                          | `curation.controller.ts`, `curation.actions.ts`                                | confirmed                        |
| 4    | Publish date formatted in America/Sao_Paulo                                | `curation.controller.ts:334`                                                   | confirmed                        |
| 5    | `linkedinCrossPostedAt` keyed guard + retry button                         | `schema/posts.ts`, `linkedin.service.ts`                                       | confirmed                        |
| 6    | `readJsonBody` maxBytes cap + origin-check on 3 cookie-only routes         | `http.ts`, `origin-check.ts`, notifications/push routes                        | confirmed                        |
| 7    | `faker` fully removed; single root `proxy.ts`; lean healthcheck            | `package.json` (no `faker` hit), `src/proxy.ts` absent, `healthcheck/route.ts` | confirmed                        |
| 8    | CSP Report-Only + `/api/csp-report` collector                              | `security-headers.ts`, `api/csp-report/route.ts`                               | confirmed                        |
| 9    | `findMany`/`findRelated` on Postgres + in-memory adapters                  | `post.repository.ts`                                                           | confirmed                        |
| 10   | Home query cached (`unstable_cache`), `[slug]` uses ISR                    | `page.tsx`, `posts/[slug]/page.tsx`                                            | confirmed                        |
| 11   | Server Actions call controller directly, no self-`fetch`                   | `post.actions.ts`                                                              | confirmed                        |
| 12   | `mapWithConcurrency` used by all 3 routines                                | `run-ingest.ts`, `run-ideate.ts`, `run-enrich.ts`, `concurrency.ts`            | confirmed                        |
| 13   | DB client config already correct for pooler; only env var pending          | `client.ts` (`max: 1, prepare: false`)                                         | confirmed — code needs no change |

No leftover code-side task found for any of the 13 phases.
