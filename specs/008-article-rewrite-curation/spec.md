# Feature Specification: Article-Rewrite Curation (pt-BR, top-3/day, Telegram digest)

**Feature Branch**: `feature/spec-article-rewrite-curation`
**Created**: 2026-07-09
**Status**: Draft
**Input**: "automatizar a criação de conteúdo: automação diária que percorre
sites famosos de tech, identifica os conteúdos mais relevantes (máx. 3/dia),
me notifica pelo Telegram com os links, e — dada minha aprovação — a IA entende
o artigo e o reescreve simplificado, com linguagem própria, profissional e
natural, em pt-BR; eu reviso e publico"

## Why (context)

The curation pipeline (`specs/006-curation-pipeline/`) is implemented and
running daily, but its product behavior diverges from what the blog owner
expects in five ways:

1. **No daily cap** — `ideate` consumes up to `ROUTINE_IDEATE_LIMIT` (10)
   queued items per run; the owner wants at most **3 proposals per day**,
   picked by relevance.
2. **Telegram is fallback-only** — it fires only when Web Push reaches zero
   devices, one message per proposal. The owner wants a **daily Telegram
   digest**: one message with the day's top themes and the **source article
   links**, reliable regardless of push subscriptions.
3. **Content is not a retelling** — today's ideate prompt asks for an
   "original idea inspired by the source, not a summary", and neither routine
   ever reads the source article (only the feed's title/summary). The owner
   wants the AI to **read and understand the article** and rewrite it:
   simplified, in the blog's own voice, professional, succinct, accessible to
   technical and non-technical readers, natural human-sounding.
4. **Language** — prompts produce English; the blog is pt-BR.
5. **Sources** — RSS support exists but ships empty (`ROUTINE_RSS_FEEDS`
   unset), so Medium and Olhar Digital are inactive.

## Goal

Adapt the existing pipeline — same state machine, same approval flow, same
never-throw side-effect discipline — so that every day it proposes **up to 3
relevant themes**, announces them in **one Telegram digest with source links**,
and (after approval) produces a **pt-BR draft that retells the source article**
with the blog's own voice, citing the source.

## Scope

1. **Default RSS feeds** (`routines/lib/feeds.ts`): ship defaults — Medium tag
   feeds (`software-engineering`, `artificial-intelligence`) and Olhar Digital
   (`https://olhardigital.com.br/feed/`). `ROUTINE_RSS_FEEDS` unset → defaults;
   the sentinel `none` disables RSS explicitly; any other value overrides.
2. **Daily proposal cap** (`routines/lib/run-ideate.ts`): before selecting,
   count proposals created in the current UTC day and derive
   `effectiveLimit = max(0, cap - createdToday)`; stop early at 0. New env
   `ROUTINE_DAILY_PROPOSAL_CAP` (default 3). `selectTrending()` keeps ranking
   by relevance. Re-runs (`workflow_dispatch`) must not exceed the cap.
3. **Telegram daily digest** (notifications module + routines):
   - `notifyDailyDigest(items)` sends **directly** to Telegram (not gated by
     Web Push), one pt-BR message listing each created proposal: title, source
     article URL, and an absolute admin deep link (`SITE_URL`-based).
   - New Bearer endpoint `POST /api/routines/digest` (server-side send —
     Telegram credentials live in the app deployment env, not in Actions).
   - `ideate` posts the digest at the end of a run that created proposals;
     a digest failure logs a warning and never fails the run (G6).
   - Per-proposal **Telegram fallback is suppressed** (Web Push per proposal
     stays); drafts/failures/published keep the fallback.
4. **pt-BR retelling prompts**:
   - `ideate-prompt.ts`: the proposal becomes an **angle for retelling the
     source article** (not an unrelated idea, not a raw summary), in pt-BR,
     with a source-credit section in the outline.
   - `enrich-prompt.ts`: write the post in **pt-BR** as a rewrite of the
     source article in the blog's own voice — simplified, professional,
     succinct, accessible to technical and non-technical readers, natural
     human style (concrete guidance: varied sentence length, no listicle
     boilerplate, no hedging filler) — and **cite the source with a link**
     (closing "Fonte" section). Output schemas unchanged.
5. **Read the source article at enrich time**:
   - New `routines/lib/article-content.ts` — fetch + extract readable text
     (`@extractus/article-extractor`, injected fetch, ~30k-char cap,
     `null` on any failure).
   - New `GET /api/routines/raw-items/[id]` + `getRawItem(id)` client method
     so `enrich` can resolve `proposal.rawItemId → sourceUrl`.
   - Fallback: when extraction fails, enrich proceeds from the proposal alone
     (still linking the source URL). **No schema migration** — content is
     fetched on demand for at most 3 approved items/day, never stored.

## Out of scope (v1)

- **X/Twitter as a source** — the official API is paid; scraping is fragile.
  Revisit if a viable access path appears. dev.to, Hacker News, Medium (RSS)
  and Olhar Digital (RSS) cover discovery meanwhile.
- **Approve/reject from Telegram** (bot webhook + commands) — the digest deep
  links into the existing authenticated admin UI; Web Push already offers
  one-tap actions. A Telegram bot round-trip needs its own auth design.
- **Storing extracted article content** on `RawItem` (schema migration) —
  unnecessary while only approved proposals (≤3/day) are ever fetched.

## Non-functional requirements

- Preserve the pipeline's disciplines: CAS transitions, idempotent routine
  POSTs (`Idempotency-Key`), best-effort/never-throw side effects (G6),
  dual-adapter persistence, token budgets.
- TDD with the existing conventions (Vitest, AAA, BDD names in pt-BR,
  coverage ≥ 80%).
- Each phase lands as an independently shippable `feature/*` PR (GitHub Flow).

## Related

- `specs/006-curation-pipeline/spec.md` — pipeline contract this builds on.
- `specs/006-curation-pipeline/gaps-and-roadmap.md` — Phases A–H history;
  this spec supersedes the "Phase D: X/Twitter" ambition with an explicit
  v1 exclusion.
