# Rodando e testando o projeto localmente

Guia direto para subir o blog na sua máquina e exercitar **tudo o que já foi
construído**: o app, a suíte de testes automatizada e o pipeline de curadoria de
ponta a ponta (rotinas → revisão no admin → publicação → notificações).

> Gerenciador de pacotes é **pnpm** (exclusivo). Instale com `npm i -g pnpm@8`.

## 1. Configuração inicial

```bash
pnpm install
cp .env.example .env.local        # variáveis de ambiente locais
```

Edite o `.env.local`. Para um teste local completo, os mínimos são:

| Variável | Para quê | Obrigatória? |
| --- | --- | --- |
| `AUTH_SECRET` | assina o JWT de sessão (`openssl rand -base64 32`) | sim |
| `AUTH_ADMIN_EMAIL` / `AUTH_ADMIN_PASSWORD` | login do admin (semeado no banco) | sim |
| `DATABASE_URL` | Postgres local (já aponta para o docker-compose) | sim* |
| `ROUTINES_API_KEY` | Bearer dos endpoints `/api/routines/*` | só p/ rotinas |
| `CLAUDE_CODE_OAUTH_TOKEN` | Claude (assinatura Pro/Max, via Agent SDK) — `ideate`/`enrich`; ou `ANTHROPIC_API_KEY` | só p/ rotinas IA |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web Push | só p/ notificações |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | fallback Telegram | opcional |

\* O Postgres é obrigatório em todos os fluxos — inclusive nos testes.

## 2. Subir o app

### Subir o banco e o app

```bash
pnpm db:up        # sobe o Postgres via docker compose
pnpm db:migrate   # aplica as migrations (Drizzle)
pnpm db:seed      # cria o admin + posts de exemplo (idempotente)
pnpm dev          # http://localhost:3000
```

O app **falha rápido** se `DATABASE_URL` faltar — o PostgreSQL é o único modo
de persistência do projeto (não existe adaptador em memória). Sem Docker, use
qualquer Postgres 15+ acessível e aponte o `DATABASE_URL` para ele.

### Entrar como admin

Acesse `http://localhost:3000/login` e use `AUTH_ADMIN_EMAIL` /
`AUTH_ADMIN_PASSWORD`. O painel de curadoria fica em `/admin/curation`.

## 3. Testes automatizados

Os testes rodam contra **PostgreSQL real** — suba e migre o banco antes
(`pnpm db:up && pnpm db:migrate`) e exporte o `DATABASE_URL` (o mesmo do
docker compose: `postgresql://blog:blog@localhost:5432/blog`). O globalSetup
do Vitest aplica as migrações e cada teste de banco trunca as tabelas no
`beforeEach`, então os arquivos rodam em série.

```bash
export DATABASE_URL=postgresql://blog:blog@localhost:5432/blog

pnpm test                                   # Vitest: unidade + integração
pnpm test:watch                             # modo watch
pnpm test:coverage                          # com cobertura (gate de 90%)

pnpm exec vitest run path/to/file.test.ts   # um único arquivo
pnpm exec vitest run -t "Deve ..."          # testes que casam com o nome
```

### E2E (Playwright)

Os specs em `e2e/` cobrem os CRUDs completos do CMS via REST e via admin UI,
incluindo os cenários de exceção (401/403/404/400/423, unicidade, mime de
upload, lockout de conta, rascunhos, versões e localização). O Playwright
**sobe o dev server sozinho** — não deixe outro processo na porta 3000.

```bash
export DATABASE_URL=postgresql://blog:blog@localhost:5432/blog
export AUTH_SECRET=dev-secret
export AUTH_ADMIN_EMAIL=admin@blog.dev
export AUTH_ADMIN_PASSWORD=uma-senha-forte
export ROUTINES_API_KEY=dev-key

pnpm db:seed        # garante o admin no banco
pnpm test:e2e       # headless
pnpm test:e2e:open  # modo interativo (UI do Playwright)
```

Na primeira vez em uma máquina nova, instale o navegador do Playwright:
`pnpm exec playwright install chromium`.

`pnpm lint` (Biome) e `pnpm lint:md` (markdownlint) reproduzem as checagens do
CI; `pnpm test:ci` roda o gate completo (build + cobertura + seed + E2E).

## 4. Exercitar o pipeline de curadoria (ponta a ponta)

Esta é a forma efetiva de testar **o que o projeto faz**. O fluxo de conteúdo é:

```text
RawItem  →  Proposal  →  Draft  →  Post
 (ingest)   (ideate)     (enrich)   (publicar no admin)
```

As rotinas são scripts `tsx` independentes que **fazem POST nos endpoints
Bearer**, então o `pnpm dev` precisa estar rodando em outro terminal e o
`ROUTINES_API_KEY` do `.env.local` precisa bater.

```bash
# Terminal 1: app rodando
pnpm dev

# Terminal 2: rodar as rotinas, em ordem
pnpm routine:ingest    # descobre itens (RSS / dev.to / Hacker News) → RawItems "queued"
pnpm routine:ideate    # Claude transforma itens "queued" em Proposals  (precisa CLAUDE_CODE_OAUTH_TOKEN ou ANTHROPIC_API_KEY)
pnpm routine:enrich    # Claude escreve o Draft de uma Proposal aprovada (precisa CLAUDE_CODE_OAUTH_TOKEN ou ANTHROPIC_API_KEY)
```

Fontes do `ingest` são ligadas/desligadas por env (`ROUTINE_RSS_FEEDS`,
`ROUTINE_DEVTO_TAGS`, `ROUTINE_HN_FRONT_PAGE`, `ROUTINE_HN_QUERIES`). Deixe em
branco para desativar uma fonte.

Passo a passo de revisão (no `/admin/curation`):

1. **`routine:ingest`** → confira os itens em `queued`.
2. **`routine:ideate`** → aparece uma **Proposal** em `/admin/curation/proposals`.
   Aprove (ou rejeite / peça revisão).
3. **`routine:enrich`** → gera o **Draft** da proposal aprovada em
   `/admin/curation/drafts`. Aprove.
4. **Publicar** o draft aprovado → cria o **Post** público (visível em `/`).
   Gera a capa best-effort via Pollinations.ai (sem chave) a partir do
   `coverImagePrompt` do draft; se as credenciais do LinkedIn + `SITE_URL`
   estiverem setadas, faz cross-post best-effort.

> As transições são *compare-and-set*: agir sobre um item que já mudou de estado
> retorna **409 Conflict** em vez de corromper o pipeline. Isso é esperado.

### Sem credencial da Anthropic?

`ingest` e a revisão/publicação no admin funcionam sem IA. Para exercitar
`ideate`/`enrich` sem custo, use uma assinatura Claude Pro/Max via
`CLAUDE_CODE_OAUTH_TOKEN` (gere com `claude setup-token`) em vez de
`ANTHROPIC_API_KEY` — ambos são aceitos pelo Agent SDK. Os testes unitários já
cobrem essa lógica com o Claude mockado (`pnpm test`), sem credencial alguma.

## 5. Notificações

- **Web Push:** com as três variáveis `VAPID_*` setadas, abra o app logado, aceite
  a permissão de notificações (registra a subscription via `/api/push/subscribe`).
  Uma nova proposal/draft dispara `notifyNewSubmission` — a notificação traz os
  botões **Aprovar/Rejeitar** e um deep-link para a tela de revisão.
- **Fallback Telegram:** quando o Web Push não alcança nenhum device (VAPID não
  configurado, sem subscriptions, ou todos os envios falham), a **mesma**
  notificação vai para o chat do Telegram (`TELEGRAM_BOT_TOKEN` +
  `TELEGRAM_CHAT_ID`). Para testar o fallback isoladamente, deixe o VAPID em
  branco e configure só o Telegram.

## 6. Observabilidade

As rotinas e a entrega de push emitem **logs JSON (pino)** no stdout; ajuste o
nível com `LOG_LEVEL` (`trace|debug|info|warn|error|fatal`). Após N falhas
consecutivas de uma rotina (`ROUTINE_FAILURE_ALERT_THRESHOLD`, padrão 3), o app
dispara um alerta de push para o admin.

## 7. Troubleshooting

| Sintoma | Causa provável / solução |
| --- | --- |
| App não sobe e cita `DATABASE_URL` | Postgres não está de pé — `pnpm db:up && pnpm db:migrate` |
| `pnpm test` falha citando `DATABASE_URL` | exporte `DATABASE_URL` apontando para o Postgres local antes de rodar |
| E2E falha ao abrir o navegador | rode `pnpm exec playwright install chromium` (uma vez por máquina) |
| Rotina retorna 401 | `ROUTINES_API_KEY` do `.env.local` ≠ do servidor, ou o `pnpm dev` não está rodando |
| `ideate`/`enrich` falham | `CLAUDE_CODE_OAUTH_TOKEN` (ou `ANTHROPIC_API_KEY`) ausente/inválido |
| `ideate` não acha nada | rode `routine:ingest` antes; só itens `queued` viram proposal |
| Porta 3000 ocupada | `lsof -ti:3000 \| xargs kill` e tente de novo |
| Resetar o banco local | `pnpm db:reset` (**destrutivo**: dropa o volume, migra e semeia de novo) |
