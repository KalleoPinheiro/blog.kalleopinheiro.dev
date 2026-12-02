# Persistence Strategy — G1 Resolution Plan

**Created**: 2026-06-04
**Status**: Planned (Phase 0 decision; implemented in Phase 1)
**Resolves**: [G1](gaps.md#g1--in-memory-persistence-incompatible-with-routines--serverless), [G13](gaps.md#g13--supabase-migration--swap-adapters)

---

## 1. Decision

Replace the in-memory production database with a **real PostgreSQL database from
Phase 1**:

- **Local development & CI**: PostgreSQL **17** via **Docker + docker-compose**
  (pinned to match Supabase's managed Postgres baseline — see §4).
- **Production**: **Supabase** (managed PostgreSQL).
- **Both environments are reached through one driver and one set of adapters**,
  using the standard Postgres wire protocol via a single `DATABASE_URL`
  connection string. No environment-specific repository code.
- **In-memory adapters are kept — but only for unit tests** (fast, no external
  dependency). The async repository ports (DIP) already make this a zero-cost
  retention.

> Concrete env-var **values** (and final names) are defined later by the project
> owner; this document uses placeholder names.

---

## 2. Does this resolve G1? (validation)

G1 had two root causes. The proposal addresses both, plus a bonus:

| G1 root cause                              | In-memory (before)                                     | Postgres local+prod (after)                                           |
| ------------------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------- |
| Routines are **separate processes**        | Don't share the per-process singleton                  | Connect to the **same** Postgres via `DATABASE_URL` → shared state ✅ |
| **Serverless** multi-instance / cold start | Singleton resets per lambda; data ephemeral            | Every instance connects to the same durable DB ✅                     |
| Dev/prod parity (was G13)                  | in-memory now, Postgres later → risky double migration | **Same engine (Postgres) from day one** ✅                            |

**Conclusion: the proposal fully resolves G1** (and folds in G13), provided two
implementation constraints are honored:

1. **Connection pooling in serverless** — see §8. Without it, concurrent lambdas
   exhaust Postgres connections. Mandatory for the Supabase/Vercel path.
2. **Migrations + idempotent seed** replace the current boot-time
   `seedDatabase()` Map population — see §6.

---

## 3. Architecture

```text
                       ┌──────────────────────────────┐
   Next.js app  ──────►│                              │
   (pages, actions,    │   getDb()  →  Drizzle ORM    │
    /api/* routes)     │   over pg (node-postgres)    │
                       │   single DATABASE_URL         │
   Routines     ──────►│                              │
   (separate procs,    └──────────────┬───────────────┘
    via HTTP API)                     │
                                      ▼
              ┌───────────────────────────────────────────┐
              │  LOCAL: docker-compose  postgres:17-alpine  │
              │  PROD:  Supabase (managed Postgres)         │
              └───────────────────────────────────────────┘
```

The same `PostgresXRepository` classes run in both environments. Only
`DATABASE_URL` changes.

---

## 4. Technology choices

| Concern           | Choice                              | Rationale                                                                                                                                                                                                                                                           |
| ----------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driver            | `pg` (node-postgres)                | Canonical client behind a transaction-mode pooler. Replaced `postgres.js` (2026-07-05): its pipelining of concurrent queries over one connection is mishandled by Supavisor transaction mode — responses got cross-wired/hung in production (porsager/postgres#970) |
| ORM / query layer | **Drizzle ORM** + `drizzle-kit`     | TypeScript-first, type-safe, SQL migrations, no codegen daemon; `drizzle-zod` keeps zod as source of truth                                                                                                                                                          |
| Local DB          | `postgres:17-alpine` (pin major 17) | Matches Supabase's managed Postgres major (17); small Alpine image                                                                                                                                                                                                  |
| Prod DB           | Supabase (Postgres)                 | Managed; reached via `DATABASE_URL` (not the JS/PostgREST SDK) so local and prod share one adapter                                                                                                                                                                  |

> **Why not the Supabase JS SDK?** It speaks PostgREST, which would diverge from
> the local Docker Postgres. Connecting both via `DATABASE_URL` (Postgres wire
> protocol) gives true parity and a single adapter implementation.
> `SUPABASE_ANON_KEY` is therefore **not required** for server-side persistence.

---

## 5. `docker-compose.yml` (local)

Placeholder env names; values come from `.env.local` (gitignored).

```yaml
services:
  db:
    image: postgres:17-alpine
    container_name: blog-curation-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  pgdata:
```

Local `DATABASE_URL` is then composed from those values, e.g.
`postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:5432/${POSTGRES_DB}`.

---

## 6. Directory layout, migrations & seed

```text
src/modules/shared/database/
  client.ts              ← getDb(): pg Pool + Drizzle singleton (DATABASE_URL)
  schema/                ← Drizzle table definitions (one source of truth)
    posts.ts
    users.ts
    raw-items.ts
    proposals.ts
    drafts.ts
    push-subscriptions.ts
  migrations/            ← drizzle-kit generated SQL (committed)
  seed.ts                ← idempotent seed (admin user, curated posts) via UPSERT
  in-memory-database.ts  ← retained for unit tests only
drizzle.config.ts        ← drizzle-kit config (schema dir, out dir, DATABASE_URL)
docker-compose.yml       ← local Postgres
```

- **Migrations** are generated with `drizzle-kit generate`, committed to git, and
  applied with `drizzle-kit migrate` (locally after `db:up`, in CI against the
  compose DB, in prod against Supabase).
- **Seed** moves from "populate Maps on boot" to an **idempotent script**
  (`ON CONFLICT DO NOTHING`/upsert) so re-running is safe in any environment.
  The existing `deterministicUuid` helper — exported from
  `src/modules/posts/data/seed-posts.ts` and already consumed by
  `src/modules/shared/database/seed.ts` — is reused so seed IDs stay stable
  across reruns.

---

## 7. Repository adapters & factory

The async ports already exist (`PostRepository`, `UserRepository`); curation
ports arrive in Phase 1. Each gets a Postgres adapter:

```text
PostgresPostRepository / PostgresUserRepository
PostgresRawItemRepository / PostgresProposalRepository
PostgresDraftRepository / PostgresPushSubscriptionRepository
```

Factory selection (e.g. `getPostRepository()`) — **no silent fallback**:

```text
DATABASE_URL present                         → Postgres adapter (dev, CI, prod)
DATABASE_URL absent + test mode              → in-memory adapter
  (test mode = NODE_ENV === "test" OR USE_IN_MEMORY === "true")
DATABASE_URL absent + NOT test mode          → throw and fail fast
```

The in-memory adapter is reachable **only** in explicit test mode. Outside it, a
missing `DATABASE_URL` is a fatal misconfiguration: the factory throws a clear
error (e.g. `"DATABASE_URL is required outside test mode"`) at startup rather
than silently serving an ephemeral in-memory store in dev/CI/prod.

This keeps controllers, pages, actions, and route handlers **unchanged** (DIP
payoff) and preserves fast, dependency-free unit tests.

---

## 8. Connection pooling in serverless (mandatory for prod)

Serverless functions open many short-lived connections. To avoid exhausting
Postgres:

- Use **Supabase's connection pooler** (transaction mode, Supavisor, port
  `6543`) for the app's runtime `DATABASE_URL`.
- Configure the `pg` pool small but concurrent (`max: 5` per instance — the
  curation queue page alone runs 4 queries in parallel) with explicit
  timeouts (`connectionTimeoutMillis`, `query_timeout`) so a dead connection
  fails fast instead of hanging the function until the platform's request
  cap. `statement_timeout` is deliberately **not** set on the pool: `pg` sends
  it as a startup-packet GUC, which Supavisor's transaction mode does not
  reliably preserve across backend reassignment — `query_timeout` is enforced
  client-side and needs no pooler cooperation. A pool-level
  `pool.on("error", …)` handler is mandatory too: `pg.Pool` is an
  EventEmitter, and an idle connection dropped by the backend otherwise
  crashes the process. `pg` sends no named prepared statements by default,
  which is what transaction-mode pooling requires.
- **Never use `postgres.js` against the transaction pooler**: it pipelines
  concurrent queries over a single connection and Supavisor cross-wires or
  drops the responses (porsager/postgres#970). Because Drizzle maps postgres.js
  rows positionally, the failure mode was _silent data corruption_ (another
  table's column landing in `publishedAt`), not an error.
- Use the **direct (non-pooled) connection** (port `5432`) only for running
  migrations (`drizzle-kit migrate`), which need a real session.

This distinction (pooled runtime URL vs direct migration URL) should be captured
when env vars are finalized.

---

## 9. New package scripts (Phase 1)

```bash
pnpm db:up        # docker-compose up -d db
pnpm db:down      # docker-compose down
pnpm db:generate  # drizzle-kit generate (create migration from schema)
pnpm db:migrate   # drizzle-kit migrate (apply migrations)
pnpm db:seed      # run idempotent seed
pnpm db:reset     # down -v && up && migrate && seed (local convenience)
```

CI (`.github/workflows/ci.yml`) gains a Postgres step: start the compose DB (or
a `services: postgres:` block), run migrations, then the integration tests.

---

## 10. Impact on the roadmap

- **Phase 1** absorbs the persistence foundation: Docker Postgres, Drizzle
  schema/migrations/seed, and Postgres adapters for **all** modules (posts,
  users, curation) — because they share the same singleton and thus the same G1
  defect. In-memory is kept for unit tests only.
- **Phase 7** shrinks from "Supabase migration (swap adapters)" to "**provision
  the Supabase production database**": create the project, point the prod
  `DATABASE_URL` at the pooler, run migrations, smoke-test. No adapter rewrite.

---

## 11. Open items (deferred to env-var definition)

- Final env-var **names and values** (`DATABASE_URL`, `POSTGRES_USER/PASSWORD/DB`,
  pooled vs direct URLs) — owner to define later.
- Whether to add an integration-test profile that runs against the compose DB in
  addition to the in-memory unit tests (recommended; finalize in Phase 8).
- Confirm Drizzle vs a raw `postgres.js`-only approach at implementation time
  (Drizzle recommended for migrations + types; decision revisitable as it is
  still documentation-only in Phase 0).
