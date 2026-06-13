# Curation Pipeline — Operations Runbook

Operational guide for the human-in-the-loop curation pipeline (spec
`specs/006-curation-pipeline/`). Covers provisioning the production database,
running the Claude Code Routines, rotating secrets, and rolling back a
publication.

For the full design, see `plan.md`, `spec.md`, and `persistence.md` in the spec
folder. All environment variables are documented with placeholders in
`.env.example` — this runbook only adds the operational *procedures*.

## Pipeline at a glance

```text
ingest.ts  ── POST /api/routines/raw-items   discover RSS items
ideate.ts  ── POST /api/routines/proposals   queued raw item → proposal (Claude)
enrich.ts  ── POST /api/routines/drafts       approved proposal → draft (Claude)
admin      ── /admin/curation                 approve at each step
publish    ── publishDraftAction              draft → Post (+ cover image, LinkedIn)
```

The routines authenticate with `Authorization: Bearer $ROUTINES_API_KEY`; the
admin panel uses the cookie session. Publication is the only step that writes a
public `Post`.

## 1. Provision the production database (Supabase)

The Postgres adapters already exist (Phase 1); production is **provisioning, not
code**. The app connects over the Postgres wire protocol — `SUPABASE_ANON_KEY`
is not needed.

1. Create the Supabase project and open **Project Settings → Database**.
2. Copy two connection strings:
   - **Pooled** (transaction mode, PgBouncer, port `6543`) — the app runtime URL.
   - **Direct** (session mode, port `5432`) — for running migrations.
3. Set the runtime `DATABASE_URL` to the **pooled** string in the deployment
   environment. The client is already tuned for the transaction pooler
   (`max: 1`, `prepare: false` in `src/modules/shared/database/client.ts`; see
   `persistence.md` §8) — no code change is required.
4. Run the migrations against the **direct** connection. `drizzle.config.ts`
   reads `DATABASE_URL`, so point it at the direct URL just for this command:

   ```bash
   DATABASE_URL="postgresql://...@db.<ref>.supabase.co:5432/postgres" pnpm db:migrate
   ```

5. Seed the idempotent baseline (admin user, curated posts). The seed is an
   UPSERT and safe to re-run:

   ```bash
   DATABASE_URL="postgresql://...:5432/postgres" pnpm db:seed
   ```

6. Smoke-test: load the public site and sign in to `/admin/curation`. A failed
   connection throws on first query — there is no silent in-memory fallback
   outside explicit test mode.

> Never point the runtime at the direct (`5432`) connection — serverless
> instances will exhaust Postgres sessions. The direct URL is migration-only.

## 2. Run the routines manually

Each routine is a standalone script. Required env: `ROUTINES_BASE_URL`,
`ROUTINES_API_KEY`, `ANTHROPIC_API_KEY` (ideate/enrich), and `ROUTINE_RSS_FEEDS`
(ingest). See `.env.example` for the full list.

```bash
pnpm routine:ingest   # discover RSS items → raw-items
pnpm routine:ideate   # queued raw items → proposals
pnpm routine:enrich   # approved proposals → drafts
```

Each script prints a JSON summary and exits `0` on success or `1` when any
non-conflict item failed (a `409` conflict is an expected no-op and keeps the
exit code `0`). A scheduler (GitHub Actions cron or external) should treat a
non-zero exit as a run failure and alert.

The routines are independent and idempotent: a re-delivered tick replays via the
`Idempotency-Key` header instead of duplicating, and content dedup on the
canonical `sourceUrl` keeps re-ingested URLs a no-op.

## 3. Rotate secrets (G14)

Rotation follows the same shape for every secret: **set the new value, redeploy,
then update every consumer that holds a copy.** Do them one at a time and verify
before revoking the old value.

### `ROUTINES_API_KEY`

The Bearer secret guarding `/api/routines/*`. It lives in two places: the app
deployment and each routine's scheduler secret.

1. Generate a new high-entropy value: `openssl rand -base64 32`.
2. Set it on the app deployment and redeploy.
3. Update the `ROUTINES_API_KEY` secret for every routine (GitHub Actions
   secret / external scheduler) so they present the new token.
4. Confirm a routine run returns `2xx`, then revoke the old value.

### Provider keys

`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, and `LINKEDIN_ACCESS_TOKEN` are read
server-side only. Rotate at the provider, update the deployment env, redeploy,
and verify (publish a test draft for OpenAI/LinkedIn; run `ideate` for
Anthropic). These are optional — unsetting one disables only its feature
(image generation or cross-posting), never publication itself.

### VAPID / Web Push keys

`NEXT_PUBLIC_VAPID_PUBLIC_KEY` is exposed to the browser, so rotating the VAPID
pair invalidates existing push subscriptions: admins must re-enable
notifications after a rotation. Generate a new pair with
`npx web-push generate-vapid-keys`, update all three VAPID vars, and redeploy.

## 4. Roll back a publication

Publishing is atomic and idempotent: `createPost()` and the draft
`approved → published` transition share one transaction, and re-publishing a
already-published draft returns `409`. To undo a publication:

1. Delete the published `Post` from the admin Posts panel (`/admin/posts`) or
   `DELETE /api/posts/{id}`. This removes it from the public site immediately.
2. The source `Draft` stays in the terminal `published` state. To publish a
   corrected version, run a fresh `enrich` pass to produce a new draft rather
   than re-publishing the old one.
3. **Best-effort side effects are not auto-reverted.** A cover image already
   stored and a LinkedIn cross-post are external to the transaction — delete the
   LinkedIn share manually if needed; the cover image is simply orphaned.

## 5. Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| App throws on first DB query | `DATABASE_URL` unset or unreachable | Set the pooled URL; check Supabase status |
| Routine returns `401` | Wrong/stale `ROUTINES_API_KEY` | Re-sync the scheduler secret (§3) |
| Routine exits `1`, summary shows `failed > 0` | Model/API or submission error | Inspect the logged item id; re-run (idempotent) |
| Proposal/draft submit returns `409` | Parent already consumed | Expected no-op; not a failure |
| Published post has no cover image | `OPENAI_API_KEY` unset or generation failed | Optional feature; check logs, re-trigger via re-publish of a new draft |
| LinkedIn not cross-posted | `LINKEDIN_*` or `SITE_URL` unset | All three are required (§3, `.env.example`) |
