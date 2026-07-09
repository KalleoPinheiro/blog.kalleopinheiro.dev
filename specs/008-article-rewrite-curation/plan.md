# Implementation Plan: Article-Rewrite Curation

**Spec**: [spec.md](./spec.md)
**Created**: 2026-07-09
**Status**: Implemented (2026-07-09 — PRs #149, #150, #151, #152, #153, #154)

Each phase is one `feature/*` branch + PR, branched from the latest `main`,
with local CI (`pnpm lint && pnpm lint:md && pnpm test`) green before push.

## Phase 0 — This spec (docs-only)

- `specs/008-article-rewrite-curation/{spec.md,plan.md}`.

## Phase 1 — Default RSS feeds

- `routines/lib/feeds.ts`: export `DEFAULT_RSS_FEEDS` (Medium
  `software-engineering` + `artificial-intelligence` tag feeds, Olhar
  Digital). `parseRssFeeds`: unset/blank → defaults; `none` → `[]`; set →
  parse as today.
- Comment update in `.github/workflows/routines-daily.yml`.
- Tests: `__tests__/unit/routines/feeds.test.ts`.

## Phase 2 — Daily proposal cap

- `routines/lib/run-ideate.ts`: `DEFAULT_DAILY_PROPOSAL_CAP = 3`; extend
  `IdeateDeps.client` with `listProposals`; count proposals with `createdAt`
  in the current UTC day; `effectiveLimit = max(0, cap - createdToday)`
  clamped by `limit`; early return (with summary) when 0.
- `routines/ideate.ts`: read `ROUTINE_DAILY_PROPOSAL_CAP` via `envInt`.
- Workflow: `ROUTINE_DAILY_PROPOSAL_CAP: ${{ vars.ROUTINE_DAILY_PROPOSAL_CAP || '3' }}`.
- Tests: cap fresh day, discounts today's proposals, early return at cap,
  ignores previous days.

## Phase 3 — Telegram daily digest

- `telegram.service.ts`: extract low-level `sendTelegramMessage(text)`;
  `sendTelegram(payload)` becomes a thin wrapper.
- `notify.ts`: `notifyDailyDigest(items: DailyDigestItem[])`
  (`{ proposalId, title, sourceUrl }`) — direct Telegram send, pt-BR message,
  absolute admin deep links via `SITE_URL` (omitted when unset); never throws.
  `pushToAdmin(payload, { telegramFallback })` — suppress fallback for
  `kind === "proposal"` only.
- New `src/modules/notifications/domain/daily-digest.schema.ts`
  (`items: min(1).max(3)`) and `src/app/api/routines/digest/route.ts`
  (Bearer + Idempotency-Key, 202).
- `routines-client.ts`: `submitDigest(payload)`.
- `run-ideate.ts`: collect created proposals (`submitProposal` returns the
  created row in `data`) → `IdeateSummary.createdProposals`.
- `routines/ideate.ts`: post digest when `createdProposals.length > 0`,
  try/catch (warn, never fail the run).
- Tests: digest formatting (with/without `SITE_URL`), direct send not gated,
  fallback suppression, never-throw, route (401/400/202), client, run-ideate.

## Phase 4 — pt-BR ideate prompt (retelling model)

- `ideate-prompt.ts`: pt-BR curator persona; proposal = retelling angle for
  the source article; outline includes source-credit section. Schema
  unchanged.
- Tests: `ideate-prompt.test.ts`.

## Phase 5 — Article fetch + pt-BR rewrite enrich

- `pnpm add @extractus/article-extractor`; use `extractFromHtml(html, url)`
  with injected fetch (same testability pattern as `rss-source.ts`).
- New `routines/lib/article-content.ts` (`fetchArticleContent`), new
  `GET /api/routines/raw-items/[id]` (+ repository `findById` on both
  adapters if missing), client `getRawItem(id)`.
- `enrich-prompt.ts`: `buildDraftPrompt(input: EnrichInput)` with
  `EnrichInput = { proposal, article: { text, url, truncated } | null }`;
  pt-BR rewrite prompt with source citation; fallback prompt when `article`
  is null. Schema unchanged.
- `run-enrich.ts` / `agent-sdk-draft-generator.ts` / `routines/enrich.ts`:
  thread `EnrichInput` through; fetch failure degrades gracefully.
- Tests: `article-content.test.ts`, `enrich-prompt.test.ts`,
  `run-enrich.test.ts`, raw-items/[id] route.

## Phase 6 — Polish + E2E verification

- Workflow comments, `ROUTINE_ENRICH_LIMIT` guidance, close this checklist.
- Local E2E: ingest → ideate (≤3 + digest with source links; re-run holds
  cap) → approve → enrich (pt-BR retelling citing source) → publish.

## Env changes

- New: `ROUTINE_DAILY_PROPOSAL_CAP` (workflow var; default 3 in code).
- Changed behavior: `ROUTINE_RSS_FEEDS` unset → defaults; `none` → disabled.
- Now load-bearing daily (names unchanged, deployment env):
  `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `SITE_URL`.
- GitHub Actions: no new secrets (Telegram send stays server-side).

## Checklist

- [x] Phase 0 — spec + plan (#149)
- [x] Phase 1 — default RSS feeds (#150)
- [x] Phase 2 — daily proposal cap (#151)
- [x] Phase 3 — Telegram daily digest (#153)
- [x] Phase 4 — pt-BR ideate prompt (#152)
- [x] Phase 5 — article fetch + pt-BR enrich (#154)
- [x] Phase 6 — polish + E2E verification
