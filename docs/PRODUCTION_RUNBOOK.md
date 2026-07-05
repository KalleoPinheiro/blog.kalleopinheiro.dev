# Runbook de produção (Supabase + Vercel)

Passo a passo para colocar o blog em produção: provisionar o banco no Supabase,
configurar os segredos no Vercel, migrar o schema, e validar o deploy. É a parte
**operacional** da Phase G (o hardening de código — readiness probe, security
headers e validação de env no boot — já está no `main`).

> Convenções de conexão (ver `persistence.md §8`): a app usa o **pooler** do
> Supabase (transaction mode / Supavisor, porta **6543**) em runtime, via
> driver `pg` (node-postgres) — **não** `postgres.js`, cujo pipelining é
> incompatível com o pooler em modo transaction (AD-006). As **migrations**
> usam a conexão **direta** (porta **5432**), que precisa de uma sessão real.

## 1. Provisionar o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) (Postgres 17, para
   casar com o major usado localmente).
2. Em **Project Settings → Database → Connection string**, copie as duas URLs:
   - **Pooled / Transaction** (porta `6543`) → será o `DATABASE_URL` de runtime.
   - **Direct** (porta `5432`) → usada só para rodar migrations.
3. Guarde a senha do banco num lugar seguro (ela compõe ambas as URLs).

## 2. Configurar os segredos no Vercel

Em **Vercel → Project → Settings → Environment Variables** (escopo
**Production**). Os nomes seguem o `.env.example`.

**Obrigatórios** (o boot falha sem eles — ver `instrumentation.ts`):

| Variável | Valor |
| --- | --- |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `DATABASE_URL` | URL **pooled** (6543) do Supabase |
| `ROUTINES_API_KEY` | `openssl rand -base64 32` (Bearer das rotinas) |

**Condicionais / por funcionalidade** (ausência degrada com elegância, não
quebra o boot):

| Variável | Habilita |
| --- | --- |
| `AUTH_ADMIN_EMAIL` / `AUTH_ADMIN_PASSWORD` / `AUTH_ADMIN_NAME` | admin semeado |
| `SITE_URL` | links canônicos, deep-link do Telegram, cross-post |
| `CLAUDE_CODE_OAUTH_TOKEN` (ou `ANTHROPIC_API_KEY`) | rotinas `ideate` / `enrich` (via Agent SDK) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web Push |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | fallback Telegram |
| `LINKEDIN_ACCESS_TOKEN` / `LINKEDIN_AUTHOR_URN` | cross-post no LinkedIn |

> Não coloque a URL **direta** (5432) como `DATABASE_URL` de runtime: em
> serverless ela esgota as conexões do Postgres. Ela é só para migrations.

## 3. Migrar o schema

As migrations precisam da conexão **direta**. A partir da sua máquina, apontando
o `DATABASE_URL` para a URL direta (5432) do Supabase:

```bash
DATABASE_URL="<URL_DIRETA_5432>" pnpm db:migrate
```

(`pnpm db:migrate` roda `drizzle-kit migrate`, que lê `DATABASE_URL` do
`drizzle.config.ts`.) As migrations ficam versionadas em
`src/modules/shared/database/migrations/`.

### Seed do admin (opcional)

```bash
DATABASE_URL="<URL_DIRETA_5432>" \
AUTH_ADMIN_EMAIL="..." AUTH_ADMIN_PASSWORD="..." AUTH_ADMIN_NAME="..." \
pnpm db:seed
```

O seed é idempotente. **Nunca** rode `pnpm db:reset` contra produção — é
destrutivo (dropa o volume).

## 4. Deploy

Faça o deploy pelo fluxo do Vercel (push na branch de produção / promote do
preview). O build não acessa o banco (`DATABASE_URL` é runtime); a validação de
env roda no **boot** do servidor e falha cedo se faltar um obrigatório.

## 5. Smoke-test (validação do deploy)

1. **Readiness probe** — o cheque primário:

   ```bash
   curl -i https://<seu-dominio>/api/healthcheck
   ```

   Esperado: **200** com `"status":"ok"` e `"database":{"status":"ok","mode":"postgres"}`.
   Um **503** com `"degraded"` significa que a app subiu mas não alcança o banco
   (revise a `DATABASE_URL` pooled).

2. **Login** em `/login` com as credenciais do admin; confirme o acesso a
   `/admin/curation`.

3. **Rotinas** (opcional) — com `ROUTINES_BASE_URL` apontando para a URL de
   produção e o `ROUTINES_API_KEY` correto, dispare `pnpm routine:ingest` e
   verifique os itens em `queued`.

## 6. E2E contra o ambiente real (opcional)

A suíte E2E (Cypress) roda localmente contra `:3000` via `pnpm test:ci`. Para
validar o ambiente deployado, o caminho prático é o smoke-test manual do §5
(healthcheck + fluxo de publicação no admin: aprovar proposta → aprovar draft →
publicar → conferir o post em `/`). O guia
[`docs/RUNNING_AND_TESTING.md`](RUNNING_AND_TESTING.md) detalha esse fluxo.

## 7. Rotação de chaves

1. Gere o novo valor (`openssl rand -base64 32` para `AUTH_SECRET` /
   `ROUTINES_API_KEY`; pelo provedor para as chaves de API).
2. Atualize a variável no Vercel (escopo Production) e faça **redeploy**.
3. Notas:
   - Rotacionar `AUTH_SECRET` **invalida as sessões ativas** (todos relogam).
   - Rotacionar `ROUTINES_API_KEY` exige atualizar também o agendador das
     rotinas (o `ROUTINES_API_KEY` que elas enviam no Bearer).
   - Trocar a senha do banco no Supabase muda **ambas** as URLs (pooled e
     direta) — atualize a `DATABASE_URL` e re-rode migrations apontando para a
     nova URL direta.

## 8. Troubleshooting

| Sintoma | Causa provável / ação |
| --- | --- |
| Boot falha citando "Missing required environment variables" | falta `AUTH_SECRET`, `DATABASE_URL` ou `ROUTINES_API_KEY` no escopo Production |
| `/api/healthcheck` → 503 `degraded` | `DATABASE_URL` pooled incorreta, banco pausado, ou rede — confira a string e o estado do projeto Supabase |
| Erros de "too many connections" sob carga | runtime apontando para a porta direta (5432) em vez do pooler (6543) |
| `pnpm db:migrate` trava/timeouts | migrations devem usar a URL **direta** (5432), não a pooled |
| Rotinas retornam 401 em produção | `ROUTINES_API_KEY` do agendador ≠ do ambiente Vercel |
