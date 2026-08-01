# blog.kalleopinheiro.dev

Blog pessoal em **Next.js 16 + TypeScript** com dois sistemas próprios embutidos:

- **Pipeline de curadoria com IA** — rotinas agendadas descobrem conteúdo,
  geram propostas e rascunhos via Claude (Agent SDK) e alimentam um fluxo de
  revisão humana no painel admin (`specs/006-curation-pipeline/`).
- **Headless CMS próprio** — um CMS config-driven no estilo Payload (sem
  GraphQL): collections, globals, validação, access control, hooks,
  versões/rascunhos, localização, auth e uploads, tudo derivado de um único
  arquivo de configuração ([`docs/cms.md`](docs/cms.md)).

…e um terceiro que **deixou de ser embutido**: o design system
[**Still Void**](https://github.com/KalleoPinheiro/still-void) nasceu como
protótipo aqui dentro (`src/app/globals.css` + `src/components/`), foi extraído
para uma biblioteca própria e voltou como dependência npm
([`@still-void/ui`](https://www.npmjs.com/package/@still-void/ui)). O blog é o
primeiro consumidor real dela — veja
[`specs/009-still-void-ui-migration/spec.md`](specs/009-still-void-ui-migration/spec.md).

Persistência é **exclusivamente PostgreSQL** (Drizzle ORM) — não existe modo
em memória. Local, CI e produção usam o mesmo banco real.

> **Documentação completa**
>
> - [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — arquitetura de todo o projeto
> - [`docs/RUNNING_AND_TESTING.md`](docs/RUNNING_AND_TESTING.md) — como rodar e testar, passo a passo
> - [`docs/cms.md`](docs/cms.md) — o headless CMS (features, REST API, decisões)
> - [`docs/PRODUCTION_RUNBOOK.md`](docs/PRODUCTION_RUNBOOK.md) — produção (Supabase + Vercel)
> - [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md) — convenções para agentes e contribuição

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19, React Compiler) |
| Linguagem | TypeScript (strict) |
| Banco | PostgreSQL 17 + Drizzle ORM (`pg`) |
| Estilo | `@still-void/ui` (design system) + Tailwind CSS v4 |
| Testes | Vitest 4 (integração contra Postgres real) + Playwright (E2E) |
| Lint/format | Biome + markdownlint |
| IA | Claude Agent SDK (rotinas ideate/enrich) |
| Pacotes | pnpm (exclusivo) |

## Como rodar (resumo)

Pré-requisitos: Node 20+, pnpm (`npm i -g pnpm`), Docker (para o Postgres local).

```bash
pnpm install
cp .env.example .env.local   # preencha AUTH_SECRET, AUTH_ADMIN_EMAIL/PASSWORD

pnpm db:up                   # Postgres via docker compose
pnpm db:migrate              # aplica as migrações (Drizzle)
pnpm db:seed                 # semeia o admin + posts de exemplo (idempotente)

pnpm dev                     # http://localhost:3000
```

Acesse `http://localhost:3000/admin` com o e-mail/senha definidos em
`AUTH_ADMIN_EMAIL`/`AUTH_ADMIN_PASSWORD`, e o CMS em `/admin/cms`.
O guia detalhado (incluindo rotinas de curadoria e troubleshooting) está em
[`docs/RUNNING_AND_TESTING.md`](docs/RUNNING_AND_TESTING.md).

## Testes

Os testes rodam contra **PostgreSQL real** — suba o banco antes:

```bash
pnpm db:up && pnpm db:migrate

DATABASE_URL=postgresql://blog:blog@localhost:5432/blog pnpm test           # Vitest (unidade + integração)
DATABASE_URL=postgresql://blog:blog@localhost:5432/blog pnpm test:coverage  # com cobertura (gate de 90%)
```

E2E (Playwright — sobe o dev server sozinho):

```bash
DATABASE_URL=postgresql://blog:blog@localhost:5432/blog \
AUTH_SECRET=dev-secret AUTH_ADMIN_EMAIL=admin@blog.dev \
AUTH_ADMIN_PASSWORD=uma-senha-forte ROUTINES_API_KEY=dev-key \
pnpm db:seed && pnpm test:e2e
```

O CI (GitHub Actions) roda lint, lint de docs, cobertura e E2E contra um
service container Postgres — veja `.github/workflows/ci.yml`.

## Estrutura

```text
src/app/          Rotas Next (páginas + /api)
src/components/   Componentes React compartilhados
src/lib/          Adaptadores finos UI ↔ domínio
src/modules/      Módulos de domínio (DDD): posts, auth, curation,
                  notifications, routines, cms, shared
routines/         Scripts cron independentes (ingest/ideate/enrich)
e2e/              Testes end-to-end (Playwright)
__tests__/        Testes Vitest (espelham src/ e routines/)
docs/             Documentação
specs/            Especificações e planos por feature
scripts/          Scripts operacionais (ex.: db-seed)
```

Cada módulo segue `domain/` (puro) → `data/` (repositórios Postgres) →
`services/` (regras + side effects) → `api/`/`actions/` (borda HTTP). Detalhes
e justificativas em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Scripts principais

```bash
pnpm dev / build / start           # ciclo do Next
pnpm lint / format                 # Biome (TS/JS)
pnpm lint:md / format:md           # markdownlint (docs)
pnpm test / test:watch             # Vitest (exige DATABASE_URL)
pnpm test:coverage                 # cobertura com thresholds de 90%
pnpm test:e2e                      # Playwright (exige DATABASE_URL + envs de auth)
pnpm db:up / db:down               # Postgres local (docker compose)
pnpm db:generate / db:migrate      # migrações Drizzle
pnpm db:seed                       # seed idempotente
pnpm db:reset                      # DESTRUTIVO: recria o volume + migra + semeia
pnpm routine:ingest                # rotina de descoberta (tb. :ideate, :enrich)
```

## Gerenciando dependências

Sempre via pnpm (`pnpm add`, `pnpm add -D`, `pnpm remove`); commite o
`pnpm-lock.yaml` junto de qualquer mudança. Nunca use npm/yarn/bun — detalhes
em `specs/003-configure-pnpm/quickstart.md`.

## Deploy

Produção roda em Vercel + Supabase (Postgres via pooler e Storage para os
uploads do CMS). O passo a passo, variáveis obrigatórias e verificações
pós-deploy estão em [`docs/PRODUCTION_RUNBOOK.md`](docs/PRODUCTION_RUNBOOK.md).
