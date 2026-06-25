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

\* Sem Postgres você ainda roda via adaptador em memória (ver §2, opção B).

## 2. Subir o app

### Opção A — com Postgres (fluxo realista, recomendado)

```bash
pnpm db:up        # sobe o Postgres via docker compose
pnpm db:migrate   # aplica as migrations (Drizzle)
pnpm db:seed      # cria o admin + posts de exemplo (idempotente)
pnpm dev          # http://localhost:3000
```

### Opção B — sem Postgres (demo rápida, dados voláteis)

```bash
USE_IN_MEMORY=true pnpm dev
```

O app **falha rápido** se `DATABASE_URL` faltar fora do modo de teste — não há
fallback silencioso. O adaptador em memória só é usado com `USE_IN_MEMORY=true`
(ou `NODE_ENV=test`).

### Entrar como admin

Acesse `http://localhost:3000/login` e use `AUTH_ADMIN_EMAIL` /
`AUTH_ADMIN_PASSWORD`. O painel de curadoria fica em `/admin/curation`.

## 3. Testes automatizados

Os testes unitários usam os adaptadores em memória — **não precisam de Postgres**.

```bash
pnpm test                                   # todos os testes unitários
pnpm test:watch                             # modo watch
pnpm test:coverage                          # com cobertura (mínimo 80%)

pnpm exec vitest run path/to/file.test.ts   # um único arquivo
pnpm exec vitest run -t "Deve ..."          # testes que casam com o nome

pnpm test:e2e                               # Cypress (precisa do server na :3000)
pnpm test:ci                                # build + server + cobertura + E2E (gate completo)
```

`pnpm lint` (Biome) e `pnpm lint:md` (markdownlint) reproduzem as checagens do CI.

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
| App não sobe e cita `DATABASE_URL` | Postgres não está de pé — `pnpm db:up`, ou use `USE_IN_MEMORY=true pnpm dev` |
| Rotina retorna 401 | `ROUTINES_API_KEY` do `.env.local` ≠ do servidor, ou o `pnpm dev` não está rodando |
| `ideate`/`enrich` falham | `CLAUDE_CODE_OAUTH_TOKEN` (ou `ANTHROPIC_API_KEY`) ausente/inválido |
| `ideate` não acha nada | rode `routine:ingest` antes; só itens `queued` viram proposal |
| Porta 3000 ocupada | `lsof -ti:3000 \| xargs kill` e tente de novo |
| Resetar o banco local | `pnpm db:reset` (**destrutivo**: dropa o volume, migra e semeia de novo) |
