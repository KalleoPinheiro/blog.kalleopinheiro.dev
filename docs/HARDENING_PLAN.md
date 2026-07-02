# Plano de Hardening — Correção, Segurança e Performance

## Context

Auditoria completa (3 frentes: segurança, performance, regras de negócio) do blog Next.js 16 com pipeline de curadoria por IA (`RawItem → Proposal → Draft → Post`). Postura geral é forte (auth em camadas, CAS + transações, zod em todas as boundaries, sem XSS/SQL injection), mas foram confirmados **7 gaps de regra de negócio**, **6 de segurança (hardening)** e **6 de performance**. Este plano corrige tudo em fases pequenas e independentemente mergeáveis — bugs de correção primeiro, depois segurança, depois performance.

**Restrições do projeto**: TDD obrigatório (Vitest, `describe('Dado ...')` / `it('Deve ...')`, testes em `__tests__/unit/` espelhando `src/`), pnpm, Biome, GitHub Flow (branch `feature|fix|sec|perf/*` a partir do `main` mais recente por fase), semantic commits, cobertura ≥80%. **Não tocar** em `routines/lib/agent-sdk-client.ts` (trabalho em andamento na branch `feature/agent-sdk-structured-output-schema`).

**Decisões do usuário**: retry de side-effects = mínimo (colunas + botão); ISR sem DB no build; CSP em Report-Only primeiro; pooler de produção desconhecido (verificar antes de mudar).

Ritual por fase: `git fetch origin main` → branch nova → testes (RED) → implementação (GREEN) → refactor → `pnpm lint && pnpm test:coverage` → rebase em `origin/main` → push → PR.

**Decisão de execução**: todas as fases correm na mesma branch de trabalho (não uma branch por fase), commitadas incrementalmente; rebase em `origin/main` antes do push final.

---

## Status

- ✅ **Tier 1 completo** (Fases 1–5, branch `fix/hardening-tier1-business-rules`):
  - Fase 1 (B1) — `runPublishSideEffects` unificado (`src/modules/curation/services/publish-side-effects.ts`), usado pela action admin e pela routine.
  - Fase 2 (B2) — `ingestRawItem` roda `ingest`+`queue` dentro de `withCurationTransaction`.
  - Fase 3 (B3+B4) — `discardRawItemAction` existe e valida `nextState` contra o status real (já estava feito antes desta branch).
  - Fase 4 (B5) — `formatPublishDate` usa `America/Sao_Paulo` (já estava feito antes desta branch).
  - Fase 5 (B6+B7) — `linkedinCrossPostedAt` (migration `0012_ambitious_zombie.sql`) guarda o cross-post por Post; botão "retry side-effects" no admin (`RetrySideEffectsAction` + `retryPublishSideEffectsAction`).
- 🔄 **Tier 2 (Segurança)** — Fase 6 e 7 feitas; Fase 8 (CSP) propositalmente adiada:
  - Fase 6 (S2+S3) — `readJsonBody` agora aceita `maxBytes` (default 1MB), rejeita `Content-Length` acima do limite e também cobre um header ausente/forjado via cap no streaming (`too_large` → 413); novo `src/modules/shared/http/origin-check.ts` (`isSameOriginRequest`, fail-closed) aplicado nas 3 rotas cookie-only (`/api/curation/notifications/action`, `/api/push/subscribe`, `/api/push/unsubscribe`) → 403 em cross-site.
  - Fase 7 (S4+S5+S6) — `@faker-js/faker` removido de `dependencies` (e do repo inteiro): `post.mock.ts` reescrito com um PRNG determinístico local (mulberry32) + `deterministicUuid`, sem dependência externa — build confirmado sem `faker` nos chunks de `.next/server`. Verificado empiricamente (marcador de log em dev) que o Next 16 carrega o `proxy.ts` da **raiz**, não `src/proxy.ts`: a versão mais completa (guard `sec-fetch-dest`) foi promovida para a raiz e `src/proxy.ts` (morto) removido. `/api/healthcheck` sem Bearer agora responde só `{ status }`; com `Authorization: Bearer $ROUTINES_API_KEY` retorna o payload completo (uptime, timestamp, database).
- ✅ **Fase 9 concluída** (branch `perf/sql-filters-pagination`, a partir de `main` pós-merge do PR 130):
  - `PostRepository` ganhou `findMany(query)` (where/ilike/arrayContains/limit/offset via `$dynamic()` no Drizzle, espelhado no in-memory) e `findRelated(slug, limit)`; `post.controller.ts` (`listPosts`, novo `getRelatedPosts`) delega, sem mais `findAll()` + filtro/paginação em memória.
  - `posts/[slug]/page.tsx` troca `listPosts(repo, {})` + `.filter().slice(0,2)` por `getRelatedPosts(repo, slug, 2)`.
  - Auditadas as 3 listagens de `curation.controller.ts` (`listRawItems`/`listProposals`/`listDrafts`): já delegam a `findByStatus` com `WHERE` no Drizzle quando um status é passado — nenhuma mudança necessária ali (filas administrativas sem paginação por design).

## Trabalho restante (próxima sessão)

Nesta ordem (ver [Sequência](#sequência)):

1. **Fase 10** — `perf/isr-public-pages` (P1): remover `force-dynamic`, `revalidate = 3600`, `generateStaticParams` vazio + `dynamicParams = true`; confirmar `pnpm build` sem `DATABASE_URL`.
2. **Fase 8** — `sec/csp-report-only` (S1): só **depois** da Fase 10 — CSP estática sem nonce (nonce força dynamic rendering, conflita com ISR); `Content-Security-Policy-Report-Only` primeiro, validar zero violações, depois promover a enforce em deploy separado.
3. **Fase 11** — `perf/server-actions-direct` (P5): `post.actions.ts` chama o controller direto, sem `fetch` HTTP interno.
4. **Fase 12** — `perf/routines-concurrency` (P4): `mapWithConcurrency` (limite 3) nos 3 runners de rotina; não tocar `agent-sdk-client.ts`.
5. **Fase 13** — `perf/db-pool` (P6): investigação primeiro (checar `DATABASE_URL` de prod / infra Vercel antes de mudar `max`/`prepare`).

Fases 1–7 e 9 completas. Retomar direto na Fase 10.

---

## Tier 1 — Correção (regras de negócio)

### ✅ Fase 1 — `fix/unify-publish-side-effects` (B1) — concluída

`src/app/api/routines/publish-draft/route.ts:14-34` publica sem cover-image nem LinkedIn (só notificação); a action admin (`curation.actions.ts:143-182`) tem os três. Viola spec §2.5 (dois caminhos de publish divergentes).

- **Testes primeiro**: novo `__tests__/unit/modules/curation/publish-side-effects.test.ts` (Dado publish concluído / Deve executar cover-image + LinkedIn + notificação; Deve nunca propagar falhas); estender testes da action e da route asserting que ambos usam o runner compartilhado.
- **Mudanças**: extrair `src/modules/curation/services/publish-side-effects.ts` com `runPublishSideEffects({ post, draft })` (deadline-bounded via `withDeadline` existente, never-throw, log por efeito) a partir de `curation.actions.ts:143-182`; route de routine passa a chamar o runner (await — endpoint cron, latência ok, seguro em serverless).
- **Verificar**: unit + publish manual no admin em dev.

### ✅ Fase 2 — `fix/ingest-queue-transactional` (B2) — concluída

`curation.controller.ts:68-79`: `ingest()` + `queue()` são dois writes não-transacionais. Crash no meio deixa item preso em `new` para sempre (re-ingest é `ON CONFLICT DO NOTHING`; nada mais faz `new → queued`).

- **Testes primeiro**: controller (Dado falha entre ingest e queue / Deve não deixar item preso em `new` — repo cujo `queue` lança; assert rollback) + testes de repositório (in-memory e postgres).
- **Mudanças**: envolver ingest+queue no `CurationTransactionRunner` existente (`curation.transaction.ts`), mesmo padrão do `submitProposal`. Status sempre via `nextState()`.
- **Verificar**: unit + `pnpm routine:ingest` local contra docker db.

### ✅ Fase 3 — `feat/discard-raw-item` (B3 + B4) — concluída

Spec §2.1 define `new|queued → discarded` (Admin), repo implementa `discard()` (`raw-item.repository.ts:100-106,212-218`), mas **nenhum** controller/action/route/UI o chama — admin não consegue descartar. Bônus: `discard()` chama `nextState("rawItem","new","discard")` mesmo com CAS `["new","queued"]` — funciona por coincidência de targets iguais.

- **Testes primeiro**: repo (Dado item `queued` / Deve descartar validando transição a partir do estado real; Dado `ideated` / Deve retornar undefined), controller (`discardRawItem`: ok/conflict), action (não-admin → UNAUTHORIZED), componente UI do botão.
- **Mudanças**: corrigir `discard()` nos dois adapters para validar `nextState` contra o status real da linha; novo `discardRawItem` no `curation.controller.ts`; `discardRawItemAction` em `curation.actions.ts` + `revalidatePath("/admin/curation")`; botão de descarte na UI de raw items em `src/app/admin/curation/`.
- **Verificar**: descartar itens `new` e `queued` via admin em dev; erro para `ideated`.

### ✅ Fase 4 — `fix/publish-date-timezone` (B5) — concluída

`curation.controller.ts:317-321` (`formatPublishDate`) usa hora local do servidor (UTC na Vercel) para blog em pt-BR → post publicado à noite (America/Sao_Paulo, UTC−3) fica com data do dia seguinte.

- **Testes primeiro**: Dado publicação às 23h UTC / Deve formatar data no fuso America/Sao_Paulo (dia anterior).
- **Mudanças**: `Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ... })`, normalizando mês para o formato atual de `PT_MONTHS`; função pura com `now: Date = new Date()` injetável.

### ✅ Fase 5 — `feat/publish-retry-minimal` (B6 + B7) — concluída

Spec §2.5: cross-post LinkedIn deve ser "keyed by Post id" (hoje `linkedin.service.ts:55-73` posta incondicionalmente) e falhas devem ser "surfaced for manual retry" (hoje só `console.error`). Decisão: escopo mínimo.

- **Testes primeiro**: LinkedIn (Dado post já cross-postado / Deve não repostar — espelhar guard de `coverImageUrl` em `cover-image.service.ts:40`); action de retry (idempotente, segunda chamada no-op).
- **Mudanças**: coluna `linkedinCrossPostedAt` (timestamp nullable) em `schema/posts.ts` + migration (`pnpm db:generate` / `db:migrate`); guard no `linkedin.service.ts` + gravação pós-sucesso; botão "Retry side-effects" no admin (post publicado com efeito pendente) chamando action que re-executa `runPublishSideEffects` (Fase 1) — idempotente por design (cover-image já keyed, LinkedIn passa a ser).
- **Verificar**: publicar com env do LinkedIn ausente → retry pelo admin → sucesso uma vez, segundo retry no-op.

---

## Tier 2 — Segurança (hardening)

### ✅ Fase 6 — `sec/http-hardening` (S2 + S3) — concluída

- **S2**: `readJsonBody` (`src/modules/shared/http/http.ts:45`) sem limite de tamanho → adicionar `maxBytes` (default ~1 MB): checar `Content-Length` + cap na leitura; resposta 413.
- **S3**: rotas POST autenticadas só por cookie (`/api/curation/notifications/action`, `/api/push/subscribe|unsubscribe`) dependem apenas de `SameSite=Lax` → novo `src/modules/shared/http/origin-check.ts` (Origin deve bater com Host; fallback `Sec-Fetch-Site`), aplicado nas 3 rotas.
- **Testes primeiro**: body acima do limite → erro sem parsear; Origin cross-site → 403; same-origin → passa.
- **Verificar**: `curl` com body grande e Origin forjado; e2e verde.

### ✅ Fase 7 — `sec/misc-hardening` (S4 + S5 + S6) — concluída

- **S4**: `@faker-js/faker` em `dependencies`, empacotado em prod via `post.repository.ts → in-memory-database.ts → seed.ts → post.mock.ts` → mover para `devDependencies` e quebrar a cadeia (dynamic `await import()` no caminho de seed, ou fixtures estáticas no mock).
- **S5**: dois arquivos proxy divergentes (`proxy.ts` raiz vs `src/proxy.ts`) → **verificar primeiro qual o Next 16 carrega** (build + teste manual), manter o de `src/` (mais completo, com guard `sec-fetch-dest`), deletar o outro, atualizar teste do proxy.
- **S6**: `/api/healthcheck` (`route.ts:12`) vaza uptime + modo do DB sem auth → retornar só `{ status: "ok" }` (detalhes atrás de Bearer se monitoring precisar).
- **Verificar**: `pnpm build` ok; grep `.next/server` por `faker` (ausente); admin ainda redireciona sem sessão; healthcheck enxuto.

### Fase 8 — `sec/csp-report-only` (S1) — **executar DEPOIS da Fase 10 (ISR)**

`security-headers.ts:16` omite CSP intencionalmente. Estratégia: policy estática (sem nonce — nonce forçaria dynamic rendering e conflitaria com ISR).

- Passo 1: adicionar `Content-Security-Policy-Report-Only` (`default-src 'self'`; `script-src 'self'` + o que o Next exigir; `style-src` provavelmente com `'unsafe-inline'` por causa do Tailwind/Next; `img-src 'self' data: https:` — covers Pollinations; `frame-ancestors 'none'`).
- Passo 2 (deploy separado, após validar zero violações em home/post/admin/login): promover para `Content-Security-Policy` enforce.
- **Testes primeiro**: `security-headers.test.ts` — Deve incluir header CSP com diretivas esperadas.
- **Verificar**: `curl -I`; console do browser nas 4 páginas.

---

## Tier 3 — Performance

### ✅ Fase 9 — `perf/sql-filters-pagination` (P3 + P2) — concluída

- **P3**: `post.controller.ts:42-49` e listas de `curation.controller.ts:82-90,155-163,204-212` fazem `findAll()` (SELECT * sem WHERE/LIMIT) e filtram/paginam em memória → estender ports com `findMany(query)` (where/ilike/limit/offset no Drizzle; in-memory espelha semântica) e delegar nos controllers.
- **P2**: `posts/[slug]/page.tsx:32` busca TODOS os posts para exibir 2 relacionados → novo `findRelated(slug, limit)` no port.
- **Testes primeiro**: repo tests nas duas implementações (paginação, filtros, related excluindo o próprio e featured).
- **Verificar**: unit + home e página de post visualmente.

### Fase 10 — `perf/isr-public-pages` (P1) — decisão: ISR sem DB no build

`src/app/page.tsx:11` e `src/app/posts/[slug]/page.tsx:20` usam `force-dynamic` (todo hit = render + query), embora `revalidatePath` já seja chamado em todas as mutações (`post.actions.ts`, `curation.actions.ts:149`) — o plumbing de invalidação existe e está neutralizado.

- **Mudanças**: remover `force-dynamic`; `export const revalidate = 3600` (safety net; `revalidatePath` continua sendo a invalidação primária); em `[slug]`: `generateStaticParams` retornando `[]` + `dynamicParams = true` (build continua sem DATABASE_URL; página cacheia no 1º acesso). Auditar `client.ts`/`getPostRepository` por acesso a env em module-init que quebre o build.
- **Testes/verificação**: `pnpm build` **sem** DATABASE_URL passa; `pnpm start` → 2º request a um post = cache HIT (`x-nextjs-cache`); editar post no admin → página reflete; e2e completo (`pnpm test:ci`).

### Fase 11 — `perf/server-actions-direct` (P5)

`post.actions.ts:33-48` fazem `fetch()` HTTP para a própria API (`/api/posts`) — round-trip + dupla serialização + re-auth desnecessários.

- **Mudanças**: chamar `listPosts`/`getPost`/etc. do controller com `getPostRepository()` diretamente, preservando o shape `ApiResult` para não tocar os callers.
- **Testes primeiro**: reescrever `post.actions.test.ts` (Deve invocar controller sem fetch HTTP).
- **Verificar**: CRUD de posts no admin + e2e.

### Fase 12 — `perf/routines-concurrency` (P4)

`run-ideate.ts:74`, `run-enrich.ts:71`, `run-ingest.ts:44-67` processam itens estritamente em sequência (latência = soma de todas as chamadas LLM/HTTP).

- **Mudanças**: novo `routines/lib/concurrency.ts` com `mapWithConcurrency(items, limit, fn)` (sem dependência nova); limite conservador 3 para LLM; `isExhausted()` (budget de tokens) checado **dentro do worker antes de puxar o próximo item**, não por batch. **Não tocar `agent-sdk-client.ts`**; se a branch em andamento mergear antes, rebase.
- **Testes primeiro**: Dado N itens e limite K / Deve manter no máx K em voo; Dado budget esgotado no meio / Deve não iniciar novas tarefas.
- **Verificar**: `pnpm routine:ingest` local; testes independentes de ordem.

### Fase 13 — `perf/db-pool` (P6) — investigação primeiro

`client.ts:42` usa `postgres(url, { max: 1, prepare: false })` (assume pooler transaction-mode). Usuário não sabe se prod tem pooler.

- **Passo 1**: inspecionar `DATABASE_URL` de produção (host/porta — Supabase pooler usa porta 6543/`pooler.supabase.com`; Neon tem `-pooler` no host) e infra Vercel.
- **Passo 2**: se pooler → nenhuma mudança (config atual correta). Se direta + serverless → manter `max:1` por instância. Se servidor long-lived direto → subir `max` (5–10) e reavaliar `prepare`.

---

## Sequência

Fases 1–4 independentes (qualquer ordem, todas pequenas) → 5 (depende da 1) → 6 → 7 → 9 → 10 → 8 (depois da 10, por causa do CSP×ISR) → 11 → 12 → 13 (investigação).

## Arquivos críticos

- `src/modules/curation/actions/curation.actions.ts`
- `src/modules/curation/api/curation.controller.ts`
- `src/modules/curation/data/raw-item.repository.ts` + `curation.transaction.ts`
- `src/app/api/routines/publish-draft/route.ts`
- `src/modules/curation/services/{linkedin,cover-image}.service.ts`
- `src/modules/shared/http/{http,security-headers}.ts`
- `src/app/page.tsx`, `src/app/posts/[slug]/page.tsx`
- `src/modules/posts/{api/post.controller.ts,data/post.repository.ts,actions/post.actions.ts}`
- `routines/lib/{run-ideate,run-enrich,run-ingest}.ts`

## Utilitários existentes a reutilizar

- `nextState()` / `TRANSITIONS` (`transitions.ts`) — toda transição de status.
- `CurationTransactionRunner` (`curation.transaction.ts`) — padrão do `submitProposal` para a Fase 2.
- `withDeadline` (em `curation.actions.ts`, extrair junto na Fase 1).
- Guard de idempotência de `cover-image.service.ts:40` — modelo para o LinkedIn (Fase 5).
- `revalidatePath` já presente nas mutações — invalidação primária do ISR (Fase 10).

## Verificação global (por fase e ao final)

1. `pnpm lint && pnpm lint:md`
2. `pnpm test:coverage` (≥80%)
3. `pnpm build` (Fase 10: **sem** DATABASE_URL)
4. `pnpm test:ci` (build + dev server + coverage + E2E) nas fases que tocam páginas/rotas
5. Fluxos manuais: publish completo (admin), discard raw item, retry de side-effect, cache HIT em post público
