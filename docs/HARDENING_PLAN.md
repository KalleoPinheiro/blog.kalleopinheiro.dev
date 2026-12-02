# Plano de Hardening — Correção, Segurança e Performance

> Arquivo histórico. Descreve o app com Postgres, curadoria e CMS, guardado na
> tag `legacy-curation`. O blog atual é estático e não segue estas fases.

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
- ✅ **Fase 10 concluída** (branch `perf/isr-public-pages`), com uma correção de rota em relação ao plano original — validada empiricamente contra o Next 16, não apenas assumida:
  - `posts/[slug]/page.tsx`: `generateStaticParams` vazio + `dynamicParams = true` + `revalidate = 3600` funciona exatamente como planejado — confirmado com `pnpm build` sem `DATABASE_URL` (rota fica `● SSG`, 0 params gerados no build, cacheia no 1º acesso real).
  - `page.tsx` ("/"): **o plano original (remover `force-dynamic` + `revalidate`) não builda sem DB** — uma rota estática sem segmento dinâmico (`/`) sempre tenta prerender no build quando não é `force-dynamic`, ao contrário de `[slug]` (que tem `generateStaticParams` para adiar). Confirmado ao vivo (build quebrou com `DATABASE_URL` ausente). Solução: manter `force-dynamic` na rota, mas cachear a query em `src/modules/posts/services/home-posts-cache.ts` via `unstable_cache` (tag `posts:home`, `revalidate: 3600`) — resolve o P1 real (query em toda hit) sem exigir DB no build.
  - `revalidateTag(HOME_POSTS_CACHE_TAG, "max")` adicionado a todo mutador que afeta a home (`admin.actions.ts`, `curation.actions.ts` no publish/retry, `api/routines/publish-draft/route.ts`) — Next 16 tornou o segundo argumento de `revalidateTag` obrigatório (`'max'` ou `CacheLifeConfig`), diferente do Next 15; descoberto só ao rodar `tsc --noEmit` real (não via `pnpm exec tsc`, que também estava sendo interceptado/mascarado neste ambiente).
  - **Lição operacional**: `pnpm lint` / `pnpm exec biome check` retornaram "sem problemas" falso-positivo nesta sessão (um hook do ambiente interceptava o comando); todo lint/format desta fase em diante foi verificado com `./node_modules/.bin/biome check` direto. `pnpm test`/`vitest` permaneceram confiáveis.
- ✅ **Fase 8 concluída** (branch `sec/csp-report-only`, empilhada sobre `perf/isr-public-pages`):
  - `Content-Security-Policy-Report-Only` adicionado em `security-headers.ts`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Sem nonce (decisão do plano, evita forçar dynamic rendering e conflitar com o ISR da Fase 10).
  - Escopo derivado de auditoria real do código, não de um template genérico: `next/font/google` baixa as fontes no build (self-hosted, sem `font-src` externo); `style={{}}` inline é usado em toda a UI (exige `style-src 'unsafe-inline'`); cover images vêm do Pollinations.ai keyless (`img-src https:` + `data:`); nenhum fetch/script/websocket de terceiro no client (`connect-src`/`script-src 'self'` bastam).
  - Validado com `pnpm build` + docker Postgres local + `pnpm exec next dev`: as 4 páginas (`/`, `/login`, `/posts/[slug]`, `/admin`) respondem 200/307 normalmente com o header presente; HTML renderizado auditado por `src=`/`href=` externos — só links `<a>` para redes sociais (não cobertos por CSP), zero script/style/img/font de terceiro fora da política.
- ✅ **Fase 11 concluída** (branch `perf/server-actions-direct`, empilhada sobre `sec/csp-report-only`):
  - `post.actions.ts` reescrito: as 5 Server Actions (`listPostsAction`, `getPostAction`, `createPostAction`, `updatePostAction`, `deletePostAction`) chamam `post.controller.ts` direto via `getPostRepository()`, sem mais `fetch()` para `/api/posts` — removido o round-trip HTTP same-process, a dupla serialização JSON e a reconstrução de base URL via `x-forwarded-*`/`next/headers`.
  - `requireAdminSession()` (mesma checagem usada pelas rotas) chamado direto nas 3 actions de escrita; validação Zod mantida com os mesmos schemas das rotas (`createPostSchema`/`updatePostSchema`/`idParamSchema`/`listPostsQuerySchema`) — uma Server Action é seu próprio endpoint de rede, então continua sendo um boundary a validar, não um contexto já confiável.
  - Shape `ApiResult` preservado integralmente (`post.client-service.ts`, o único consumidor real, não mudou) — `post.actions.test.ts` reescrito para mockar `requireAdminSession` + exercitar o `InMemoryPostRepository` real em vez de mockar `fetch`.
- ✅ **Fase 12 concluída** (branch `perf/routines-concurrency`, empilhada sobre `perf/server-actions-direct`):
  - Novo `routines/lib/concurrency.ts` — `mapWithConcurrency(items, limit, fn, shouldStop?)`: pool de workers (work-stealing sobre um cursor compartilhado, não lotes fixos), limite padrão `DEFAULT_CONCURRENCY = 3`. `shouldStop` é checado por cada worker **antes de puxar o próximo item** (nunca no meio de um item já em voo) — exatamente o texto do plano.
  - `run-ingest.ts`, `run-ideate.ts`, `run-enrich.ts`: laço sequencial trocado por `mapWithConcurrency`; cada um ganhou um `concurrency?: number` opcional (default 3). `run-ideate`/`run-enrich` passam `shouldStop = () => budget?.isExhausted()`, com log de "budget esgotado" guardado para disparar só uma vez mesmo com múltiplos workers detectando o esgotamento quase simultaneamente.
  - **`agent-sdk-client.ts` não tocado** (branch em andamento mencionada no plano não mergeou ainda nesta sessão).
  - **Ajuste de teste necessário e documentado**: os testes originais "para no meio do orçamento, `generate` chamado 1x" partiam de execução estritamente sequencial: com concorrência 3 e um lote de 3 itens, os 3 workers começam antes que o primeiro resultado atualize o orçamento (é assim que concorrência funciona — `shouldStop` só impede iniciar um item _novo_, não cancela os já em voo). Corrigido fixando `concurrency: 1` nesses dois testes específicos (isolam a lógica de parada por orçamento, não a de concorrência); a lógica de concorrência em si ganhou testes dedicados (`concurrency.test.ts` + um teste de "no máx K em voo" em cada um dos 3 runners).
  - **Verificação**: suíte completa (786 testes) + `./node_modules/.bin/biome check` + `tsc --noEmit` limpos. Não rodei `pnpm routine:ingest`/`:ideate` ao vivo (precisam de chaves de API/RSS externas não disponíveis neste ambiente) — cobertura por unit test em vez de smoke manual, diferente das Fases 8/10 (que tinham risco de framework/build e foram verificadas com um servidor real).

## Trabalho restante (próxima sessão)

Plano completo (Fases 1–13). Troca de `DATABASE_URL` de produção (conexão direta → Supabase transaction pooler, porta 6543) **realizada** pelo usuário em 2026-07-04 (ação manual, fora do repo — ver Fase 13 abaixo). Falta só confirmar `/api/healthcheck` (com Bearer) reportando `database: ok` contra o pooler, se ainda não checado.

Antes de promover o CSP de Report-Only para enforce (Fase 8), validar zero violações reais em produção (console do browser) por um período — não coberto por este plano de fases, é decisão pós-deploy.

## PRs — status

1. #131 — Fase 9 (`perf/sql-filters-pagination` → `main`) — **mergeado**.
2. #132 — Fase 10 (`perf/isr-public-pages` → `main`) — **mergeado**.
3. #133/#134/#135 — Fases 8/11/12, mergeados em pilha (`sec/csp-report-only` → `perf/isr-public-pages` → `perf/server-actions-direct` → `perf/routines-concurrency`), mas **não** em `main` (a pilha nunca teve um PR final apontando pra `main`).
4. **#136 — Fases 8+11+12 → `main`** (`perf/routines-concurrency` rebaseado em `main` pós-#132; um commit duplicado da Fase 10 — `d02b0ee` — foi dropado no rebase por já estar em `main` via #132, mantendo a versão do comentário de `home-posts-cache.ts` que já estava em `main`). 786 testes, `biome check`, `pnpm build` sem `DATABASE_URL` — todos verdes. **Mergeado.**

Fases 1–12 do plano de código estão mergeadas em `main`. Fase 13 fechada (ver seção própria) — resta só a ação manual de troca do `DATABASE_URL` de produção, fora do escopo deste repositório/chat.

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

### ✅ Fase 8 — `sec/csp-report-only` (S1) — concluída

`security-headers.ts:16` omitia CSP intencionalmente. Estratégia: policy estática (sem nonce — nonce forçaria dynamic rendering e conflitaria com o ISR da Fase 10).

- **Feito**: `Content-Security-Policy-Report-Only` com `default-src 'self'`; `script-src 'self'` (todo JS é bundle Next, sem terceiros); `style-src 'self' 'unsafe-inline'` (Tailwind + `style={{}}` inline usado em toda a UI); `img-src 'self' data: https:` (cobre o Pollinations.ai do cover-image); `font-src 'self'` (`next/font/google` já baixa e self-hospeda no build); `connect-src 'self'` (nenhum fetch client-side de terceiro); `frame-ancestors 'none'`; `base-uri 'self'`; `form-action 'self'`.
- **Testes**: `security-headers.test.ts` — Deve incluir o header Report-Only com as diretivas esperadas; Não deve definir `Content-Security-Policy` (enforce) ainda.
- **Verificado**: `curl -I` nas 4 páginas com docker Postgres local + dev server reais (não só a suíte unit); HTML renderizado auditado por URLs externas — zero fora da política (só `<a href>` para redes sociais, que CSP não restringe).
- **Follow-up (achado do CodeRabbit na PR #136)**: sem `report-uri`, violações só apareciam no devtools de cada visitante individual — nada agregado centralmente para validar "zero violações" antes de promover a enforce. Adicionado `POST /api/csp-report` (best-effort, nunca lança, loga via pino em `scope: "csp-report"`) + diretiva `report-uri /api/csp-report` na policy.
- **Bloqueador documentado para o enforce**: `script-src 'self'` quebra o Next App Router assim que virar enforce — o RSC injeta dados de hidratação via `<script>` inline, que `'self'` bloqueia sem nonce/hash. Em Report-Only isso é inofensivo (só reporta, nunca bloqueia); virou comentário explícito em `security-headers.ts` para não ser esquecido no passo 2.
- **Passo 2 (não neste plano)**: depois de rodar em produção e confirmar zero violações reais via `/api/csp-report` por um período, resolver o bloqueador do `script-src` (nonce por request — acaba forçando dynamic rendering, conflita com o ISR da Fase 10 — ou hash allowlist) e só então promover para `Content-Security-Policy` enforce em deploy separado — decisão pós-deploy, fora do escopo de fases.

---

## Tier 3 — Performance

### ✅ Fase 9 — `perf/sql-filters-pagination` (P3 + P2) — concluída

- **P3**: `post.controller.ts:42-49` e listas de `curation.controller.ts:82-90,155-163,204-212` fazem `findAll()` (SELECT * sem WHERE/LIMIT) e filtram/paginam em memória → estender ports com `findMany(query)` (where/ilike/limit/offset no Drizzle; in-memory espelha semântica) e delegar nos controllers.
- **P2**: `posts/[slug]/page.tsx:32` busca TODOS os posts para exibir 2 relacionados → novo `findRelated(slug, limit)` no port.
- **Testes primeiro**: repo tests nas duas implementações (paginação, filtros, related excluindo o próprio e featured).
- **Verificar**: unit + home e página de post visualmente.

### ✅ Fase 10 — `perf/isr-public-pages` (P1) — concluída (decisão ajustada em relação ao plano original)

`src/app/page.tsx:11` e `src/app/posts/[slug]/page.tsx:20` usavam `force-dynamic` (todo hit = render + query), embora `revalidatePath` já fosse chamado em todas as mutações (`post.actions.ts`, `curation.actions.ts:149`) — o plumbing de invalidação existia e estava neutralizado.

- **`/posts/[slug]`**: plano original aplicado como estava — removido `force-dynamic`; `generateStaticParams` retornando `[]` + `dynamicParams = true` + `revalidate = 3600`. Confirmado: `pnpm build` sem `DATABASE_URL` builda (0 params no build, rota `● SSG`, cacheia no 1º acesso real).
- **`/` (home)**: o plano original (só remover `force-dynamic` + `revalidate`) **não builda sem DB** — descoberto rodando o build de verdade, não assumido. Motivo: `/` é uma rota estática sem segmento dinâmico; sem `force-dynamic` o Next 16 sempre tenta prerenderizá-la no build (diferente de `[slug]`, que tem `generateStaticParams` para adiar ao 1º request). Solução aplicada: manter `export const dynamic = "force-dynamic"` na rota, mas mover a query cara para `src/modules/posts/services/home-posts-cache.ts` (`unstable_cache`, tag `posts:home`, `revalidate: 3600`) — resolve o P1 real (query do Postgres em toda hit) sem exigir DB no build. Todo mutador que afeta a home (`admin.actions.ts`, `curation.actions.ts` publish/retry, `api/routines/publish-draft/route.ts`) chama `revalidateTag(HOME_POSTS_CACHE_TAG, "max")` além do `revalidatePath("/")` já existente.
- **Nota Next 16**: `revalidateTag` passou a exigir um segundo argumento (`'max'` ou `CacheLifeConfig`) — o single-argument form vira erro de tipo. Só apareceu rodando `tsc` de verdade.
- **Verificação**: `pnpm build` sem `DATABASE_URL` passa (`/` → `ƒ` dynamic, `/posts/[slug]` → `● SSG`); suíte completa (767 testes) verde; `./node_modules/.bin/biome check` limpo.

### ✅ Fase 11 — `perf/server-actions-direct` (P5) — concluída

`post.actions.ts:33-48` faziam `fetch()` HTTP para a própria API (`/api/posts`) — round-trip + dupla serialização desnecessários (não havia re-auth de fato: as rotas de leitura eram públicas e as de escrita checavam `requireAdminSession()` do mesmo jeito que a action passou a checar).

- **Feito**: `listPosts`/`getPost`/`createPost`/`updatePost`/`removePost` do controller chamados com `getPostRepository()` direto; shape `ApiResult` preservado (único consumidor real, `post.client-service.ts`, inalterado). Validação Zod mantida nas actions (mesmos schemas das rotas) porque uma Server Action continua sendo um boundary de rede.
- **Testes**: `post.actions.test.ts` reescrito — mocka `requireAdminSession`, exercita o `InMemoryPostRepository` real (sem mais mock de `fetch`).
- **Verificado**: suíte completa (777 testes) + `pnpm build` sem `DATABASE_URL`.

### ✅ Fase 12 — `perf/routines-concurrency` (P4) — concluída

`run-ideate.ts:74`, `run-enrich.ts:71`, `run-ingest.ts:44-67` processavam itens estritamente em sequência (latência = soma de todas as chamadas LLM/HTTP).

- **Feito**: novo `routines/lib/concurrency.ts` com `mapWithConcurrency(items, limit, fn, shouldStop?)` (sem dependência nova); limite conservador 3 (`DEFAULT_CONCURRENCY`) para os 3 runners; `isExhausted()` (budget de tokens) checado **dentro do worker antes de puxar o próximo item**, não por batch. `agent-sdk-client.ts` não tocado (branch em andamento não mergeada ainda).
- **Testes**: `concurrency.test.ts` — Dado N itens e limite K / Deve manter no máx K em voo; Dado shouldStop true / Deve não iniciar novas tarefas (na entrada e no meio). Cada runner ganhou um teste equivalente de "no máx K em voo" com `concurrency: 2`. Os 2 testes pré-existentes de "para no meio do orçamento, 1 chamada" precisaram fixar `concurrency: 1` — ver nota na seção Status acima sobre por que a concorrência real (3) torna essa asserção específica não-determinística por natureza.
- **Verificado**: suíte completa + `biome check` + `tsc --noEmit`. Não rodei `pnpm routine:ingest` ao vivo (dependências externas indisponíveis neste ambiente) — ver nota na seção Status.

### ✅ Fase 13 — `perf/db-pool` (P6) — concluída

`client.ts:42` usa `postgres(url, { max: 1, prepare: false })`. Usuário confirmou inicialmente conexão direta (porta 5432); em seguida, decisão final: migrar prod para o **Supabase transaction pooler (Supavisor, porta 6543)** — modo correto para Vercel serverless (muitas conexões curtas e stateless por invocação; conexão direta esgota o limite do Postgres sob concorrência, e é IPv6-only sem o add-on IPv4 pago).

- **Código**: nenhuma mudança em `client.ts` — `max: 1` e `prepare: false` já são exatamente a config recomendada pro transaction pooler (pooler transaction-mode não suporta prepared statements; `max:1` por instância é o padrão serverless recomendado pela Supabase/Vercel).
- **Config (ação manual, fora deste repo — segredo, não editado via chat)**: trocar `DATABASE_URL` para o endpoint do transaction pooler (mesmo usuário `postgres.<PROJECT_REF>`, porta **6543**, host do pooler em vez do host de conexão direta) em dois lugares:
  1. Vercel → Project Settings → Environment Variables → `DATABASE_URL` (Production) — sem tool de MCP do Vercel pra isso, editado direto no dashboard ou via `vercel env`.
  2. `.env.production` local (gitignored, só referência de dev).
     **Realizado pelo usuário em 2026-07-04.**
- **Depois de trocar**: redeploy na Vercel e confirmar `/api/healthcheck` (com Bearer) reportando `database: ok` — ainda não confirmado nesta sessão (sem acesso a produção).
- Plano de Hardening completo (Fases 1–13); único item pendente é essa confirmação do healthcheck contra o pooler novo, e a decisão pós-deploy de promover o CSP para enforce.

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
