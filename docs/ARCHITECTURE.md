# Arquitetura do projeto

Visão completa de como o blog.kalleopinheiro.dev é construído: os módulos, o
modelo de dados, as bordas HTTP, a estratégia de testes e as decisões que
sustentam tudo. Este documento é o mapa; os detalhes de cada área vivem nos
documentos específicos linkados ao longo do texto.

## 1. Visão geral

O projeto é um monólito Next.js 16 (App Router) com o domínio organizado em
módulos DDD-style sob `src/modules/`. Três "produtos" convivem no mesmo app:

1. **O blog** — páginas públicas (posts, tags, RSS, sobre) + painel admin
   com autenticação própria.
2. **O pipeline de curadoria com IA** — máquina de estados
   `RawItem → Proposal → Draft → Post` alimentada por rotinas agendadas que
   usam o Claude Agent SDK, com revisão humana no admin
   (`specs/006-curation-pipeline/`).
3. **O headless CMS** — CMS config-driven no estilo Payload (sem GraphQL),
   com REST API em `/api/cms` e admin UI em `/admin/cms`
   ([`docs/cms.md`](cms.md)).

```text
┌─────────────────────────────── Next.js 16 ───────────────────────────────┐
│  src/app (rotas)                                                         │
│   ├─ páginas públicas      ├─ /admin (+ /admin/cms)   ├─ /api/*          │
│  src/lib (adaptadores UI)                                                │
│  src/modules (domínio)                                                   │
│   posts │ auth │ curation │ notifications │ routines │ cms │ shared      │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ Drizzle ORM (pg)
        ┌───────▼────────┐        ┌──────────────────┐
        │  PostgreSQL     │        │ Storage de mídia │
        │  (único modo)   │        │ disco ou Supabase│
        └────────────────┘        └──────────────────┘

routines/ (fora do build Next): ingest → ideate → enrich, via cron,
POSTando nos endpoints Bearer /api/routines/*.
```

## 2. Convenção de módulo

Todo módulo em `src/modules/<feature>/` segue a mesma anatomia:

| Pasta | Responsabilidade | Regra |
| --- | --- | --- |
| `domain/` | Tipos, schemas Zod, máquinas de estado | Puro: sem I/O, sem framework |
| `data/` | Repositórios (ports assíncronos) + adapter Postgres | Consumidores dependem do port, nunca do adapter |
| `services/` | Regras de negócio e wrappers de side effects | Side effects são best-effort (nunca revertem a ação) |
| `api/` | Controllers/helpers de route handler | Mapeiam result values → HTTP |
| `actions/` | Server actions do Next | Camada fina sobre services |

`src/modules/shared/` é infraestrutura transversal: `database/` (client
Drizzle, schema, migrações, seed), `http/`, `idempotency/`, `logging/`
(pino) e `config/` (validação de env no boot).

**Result values, não exceções.** Falhas esperadas são valores de retorno
discriminados (`{ ok: false, reason: "conflict" | "forbidden" | ... }`);
controllers as convertem em status HTTP (409, 403…). Exceções ficam
reservadas para o inesperado (bug, banco fora).

## 3. Persistência — PostgreSQL como único modo

Não existe adaptador em memória: **`DATABASE_URL` é obrigatório em todos os
ambientes, inclusive nos testes**. As fábricas `get*Repository()` retornam
sempre o adapter Postgres sobre o client compartilhado
(`src/modules/shared/database/client.ts`).

Pontos importantes do client:

- Driver **`pg`** (não postgres.js), deliberadamente: é o comportamento
  seguro atrás do pooler em modo transação do Supabase (Supavisor) — ver
  comentário em `client.ts` e `docs/persistence.md`.
- Timeouts client-side (`query_timeout`, `connectionTimeoutMillis`) para
  falhar rápido em vez de pendurar a função serverless.
- Migrações via Drizzle Kit (`pnpm db:generate` / `pnpm db:migrate`),
  arquivos em `src/modules/shared/database/migrations/`.

Escritas multi-passo rodam em transação (padrão `with*Transaction` em
`curation/data/*.transaction.ts` e `cms/data/cms.transaction.ts`): os
repositórios aceitam um `DatabaseExecutor` (client raiz ou transação), então
o mesmo código funciona dentro e fora de um `db.transaction()`.

### Modelo de dados (12 tabelas)

| Grupo | Tabelas | Observações |
| --- | --- | --- |
| Blog | `posts` | Conteúdo publicado do blog |
| Auth do blog | `users`, `login_attempts` | Admin + rate limit de login |
| Curadoria | `raw_items`, `proposals`, `drafts`, `push_subscriptions` | Estados da máquina + Web Push |
| Rotinas | `routine_health` | Streak de falhas por rotina (alertas) |
| Infra | `idempotency_keys` | Idempotência dos endpoints de rotina |
| CMS | `cms_documents`, `cms_versions`, `cms_globals` | Documentos JSONB genéricos — criar collection não exige migração |

## 4. O pipeline de curadoria (resumo)

A máquina de estados é a fonte de verdade: toda mudança de status passa por
`nextState()` (`src/modules/curation/domain/transitions.ts`), que rejeita
transições ilegais em tempo de compilação (call sites estáticos) ou com
`IllegalTransitionError` → HTTP 409 (valores vindos do banco).

Escritas de transição são **compare-and-set**: o repositório casa o estado
esperado; um miss retorna `{ ok: false, reason: "conflict" }` (409), nunca
sobrescreve às cegas. Passos múltiplos (consumir RawItem **e** criar
Proposal) rodam numa transação só.

As rotinas (`routines/ingest.ts`, `ideate.ts`, `enrich.ts`) são scripts
`tsx` independentes do build Next, executados por cron, que POSTam nos
endpoints Bearer `/api/routines/*` com chave de idempotência. A lógica
testável vive em `routines/lib/`; o LLM entra via Claude Agent SDK
(`routines/lib/agent-sdk-client.ts`) com saída estruturada validada por Zod.

Notificações (Web Push com fallback Telegram) e cross-posts disparam
pós-commit e **nunca lançam**: toda falha vira valor de outcome (spec G6) —
uma entrega que falhou jamais desfaz a ação que a disparou.

## 5. O headless CMS (resumo)

Documentação dedicada em [`docs/cms.md`](cms.md). O essencial:

- Tudo deriva de `src/modules/cms/cms.config.ts`: collections (`users`,
  `media`, `categories`, `pages`) e globals (`site-settings`), com 15 tipos
  de field, validação, unicidade, access control por operação (boolean ou
  `Where` row-level), field-level access, hooks, versões + rascunhos,
  localização pt/en, auth por collection (JWT + API keys + lockout) e
  uploads.
- **Local API** (`services/cms.ts`) para código de servidor e **REST API**
  (`api/cms.controller.ts` atrás da rota catch-all
  `src/app/api/cms/[[...segments]]/route.ts`) para clientes — sem GraphQL,
  por decisão.
- Admin UI em `/admin/cms` gerada do config (list views, formulários por
  field, globals), protegida pela sessão admin do blog.
- Documentos são JSONB genéricos; where-queries são filtradas em Node pelo
  matcher puro do domínio (trade-off documentado; o compilador para SQL é a
  otimização futura, atrás do mesmo port).
- Uploads: port `FileStorage` com dois adapters — disco (`public/`, dev)
  e **Supabase Storage** (produção, selecionado pelas envs `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, `CMS_STORAGE_BUCKET`).

## 6. Autenticação e segurança

Duas autenticações independentes, com separação de domínio criptográfico:

| | Blog admin | CMS (por collection) |
| --- | --- | --- |
| Credencial | e-mail + senha (scrypt) | e-mail + senha (scrypt) ou API key |
| Sessão | JWT HS256 em cookie httpOnly | JWT HS256 em cookie `cms-token` ou Bearer |
| Segredo | `AUTH_SECRET` | `AUTH_SECRET` com prefixo `cms:` — um token do CMS nunca valida como sessão do blog |
| Proteções | rate limit por `login_attempts` | lockout por tentativas no próprio documento |

Demais camadas: headers de segurança + CSP com report endpoint
(`shared/http/security-headers.ts`), corpo JSON limitado (413), saneamento
de payloads (chaves fora do schema são descartadas), saneamento de nome de
arquivo com bloqueio de path traversal, endpoints de rotina atrás de Bearer
(`ROUTINES_API_KEY`) + idempotência. O boot valida env obrigatória em
produção (`src/instrumentation.ts`) e falha rápido.

## 7. Estratégia de testes

Regra do projeto: **TDD, e testes de banco rodam contra Postgres real** —
sem dublês de persistência.

| Camada | Ferramenta | O que cobre |
| --- | --- | --- |
| Domínio puro | Vitest (jsdom/node) | validação, máquinas de estado, where-matcher, localização |
| Integração | Vitest + Postgres real | repositórios, transações (commit/rollback/CAS), services, controllers e route handlers com persistência real |
| Componentes | Vitest + Testing Library | componentes admin interativos |
| E2E | Playwright | fluxos completos pela UI e REST: CRUDs de todas as collections, exceções (401/403/404/400/423), uploads, drafts/versões, localização |

Infraestrutura: o `globalSetup` do Vitest aplica as migrações no banco de
`DATABASE_URL`; cada arquivo de teste que toca banco chama
`truncateAllTables()` (`__tests__/setup/test-db.ts`) no `beforeEach`; os
arquivos rodam em série (`fileParallelism: false`) porque o banco é
compartilhado. Cobertura mínima de 90% (linhas/branches/funções/statements)
é gate de CI. Nomenclatura BDD em pt-BR (`describe("Dado …")` /
`it("Deve … quando …")`) com padrão AAA.

## 8. CI/CD

GitHub Actions (`.github/workflows/ci.yml`): Biome + markdownlint, testes
com cobertura e E2E Playwright — tudo contra um service container
`postgres:17`. Deploy em Vercel com Supabase (Postgres + Storage); ver
[`docs/PRODUCTION_RUNBOOK.md`](PRODUCTION_RUNBOOK.md).

## 9. Registro de decisões

| Decisão | Motivo | Onde |
| --- | --- | --- |
| pnpm exclusivo | instalações determinísticas e rápidas | `CLAUDE.md` |
| `pg` em vez de postgres.js | segurança atrás do Supavisor (modo transação) | `client.ts`, `docs/persistence.md` |
| Eliminar o banco em memória | um único caminho de persistência; testes exercitam o comportamento real do Postgres (constraints, JSONB, transações) | este doc §3/§7 |
| CMS sem GraphQL | requisito do produto; REST cobre o contrato | `docs/cms.md` |
| CMS em JSONB genérico | criar collection sem migração; trade-off: where em Node | `docs/cms.md` |
| Rotinas fora do build Next | scripts cron independentes, deploy desacoplado | `AGENTS.md`, spec 006 |
| Side effects nunca revertem ações | notificação falha ≠ publicação desfeita (G6) | spec 006 |
| Playwright para E2E | roda igual local/CI com Chromium gerenciado | `playwright.config.ts` |
