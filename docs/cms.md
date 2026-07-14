# Headless CMS (config-driven, estilo Payload — sem GraphQL)

Implementação própria de um headless CMS no módulo `src/modules/cms`,
seguindo a arquitetura do projeto (domínio puro → repositórios duais →
serviços → API/UI). Todo o comportamento deriva de um único config
(`src/modules/cms/cms.config.ts`): validação, REST API, access control,
hooks, versões/rascunhos, localização, auth, uploads e a admin UI.

## Visão geral

```text
src/modules/cms/
  cms.config.ts    Config do site: collections + globals (fonte da verdade)
  instance.ts      Singleton (globalThis) usado por rotas e páginas server
  domain/          Puro: fields, where, validação, locale, query, tipos
  data/            Repositórios (ports) com adapters in-memory e Postgres
  services/        Local API (cms.ts), auth, storage de arquivos, access
  api/             Controller REST + form-schema serializável do admin
src/app/api/cms/[[...segments]]/route.ts   Rota catch-all da REST API
src/app/admin/cms/                          Admin UI config-driven
```

## Features (paridade com o modelo do Payload)

| Feature | Como |
| --- | --- |
| Collections config-driven | `CollectionConfig` com `fields: Field[]` |
| Globals (singletons) | `GlobalConfig` + `findGlobal`/`updateGlobal` |
| Field types | text, textarea, email, number, checkbox, date, select, radio, relationship, upload, array, group, blocks, json, richText |
| Validação | derivada do config (`required`, min/max, options, `validate` custom, recursão em array/group/blocks) |
| Defaults e saneamento | `defaultValue` (valor ou função); chaves desconhecidas descartadas |
| Unicidade | `unique: true` verificado por lookup antes de cada escrita |
| Access control | por operação (`create/read/update/delete`), retornando `boolean` **ou** `Where` (row-level) |
| Field-level access | `access.read` oculta na leitura; `access.update` descarta a escrita |
| Hooks | `beforeValidate`, `beforeChange`, `afterChange`, `afterRead`, `beforeDelete`, `afterDelete`, `afterLogin` |
| Versions + drafts | snapshots por escrita, `maxPerDoc`, `_status`, leitura `draft: true`, restore |
| Localização | `localized: true` por campo; leitura por `locale` com fallback e `locale=all` |
| Auth por collection | `auth: true`: login JWT (cookie httpOnly + Bearer), lockout, `me`, API keys |
| Uploads | `upload: true`: multipart, mime/tamanho, dedupe de nome, storage em disco sob `public/` |
| Where queries | `equals, not_equals, in, not_in, like, contains, exists, greater_than[_equal], less_than[_equal]` + `and`/`or` |
| Paginação/ordenação | envelope Payload (`docs, totalDocs, page, totalPages, …`), `sort: "-campo"` |
| Populate | `depth` resolve relationships/uploads recursivamente respeitando o access da collection alvo |
| REST API | tudo acima sob `/api/cms` — **sem GraphQL, por decisão** |
| Admin UI | `/admin/cms` gerada do config (list view, forms, globals, drafts, locales) |

## Local API (server-side)

```ts
import { getCmsInstance } from "@/modules/cms/instance";

const { cms } = getCmsInstance();
const pages = await cms.find({
  collection: "pages",
  where: { _status: { equals: "published" } },
  sort: "-createdAt",
  locale: "pt",
  depth: 1,
  overrideAccess: true, // código de servidor confiável
});
```

Toda operação retorna um **result value** (`{ ok: true, data } | { ok: false,
reason }`), nunca lança para falhas esperadas — o mesmo contrato do módulo de
curadoria. `reason ∈ { unknown_collection, unknown_global, not_found,
forbidden, invalid }` (com `issues` em `invalid`).

## REST API

| Método/rota | Operação |
| --- | --- |
| `GET /api/cms/:collection` | find (`where`, `limit`, `page`, `sort`, `depth`, `locale`, `draft`) |
| `POST /api/cms/:collection` | create (JSON, ou multipart `file` + `_payload`) |
| `GET/PATCH/DELETE /api/cms/:collection/:id` | findById / update / delete |
| `GET /api/cms/:collection/:id/versions` | histórico de versões |
| `POST /api/cms/:collection/versions/:versionId` | restaurar versão |
| `POST /api/cms/:collection/login` \| `logout` | auth (cookie `cms-token` + token no corpo) |
| `GET /api/cms/:collection/me` | usuário atual da collection |
| `POST /api/cms/:collection/:id/api-key` | regenerar API key (self/admin) |
| `GET/POST /api/cms/globals/:slug` | ler / atualizar global |

`where` aceita JSON (`?where={"slug":{"equals":"home"}}`) ou bracket-form
(`?where[slug][equals]=home`, com `[or][0]…`). Autenticação por
`Authorization: Bearer <jwt>`, `Authorization: <collection> API-Key <key>`,
cookie `cms-token`, ou a sessão admin do blog (ator `_admin`).

Erros seguem o envelope compartilhado (`jsonError`): 400 validação (com
`issues`), 401 não autenticado, 403 sem permissão, 404 inexistente,
405 método, 413 corpo grande, 423 conta travada.

## Decisões e trade-offs

- **Sem GraphQL** — requisito do projeto; a REST cobre o contrato inteiro.
- **Storage genérico em JSONB** (`cms_documents`/`cms_versions`/`cms_globals`):
  criar collection nunca exige migração. O custo: o adapter Postgres filtra
  where-queries em Node (via o mesmo matcher puro do domínio) após restringir
  por collection — um compilador de operadores para SQL/JSONB é a otimização
  futura natural, atrás do mesmo port.
- **Auth interna fora dos reads**: `hash`, `loginAttempts`, `lockUntil` vivem
  no documento (modelo Payload) mas são removidos de toda leitura; `apiKey`
  só aparece para o próprio usuário ou `_admin`. JWT com separação de domínio
  do `AUTH_SECRET` (prefixo `cms:`) — um token do CMS nunca valida como
  sessão do blog.
- **Rascunhos**: `update({ draft: true })` grava **apenas** um snapshot; o
  documento publicado permanece intacto até publicar (update normal ou
  `_status: "published"`). Leituras com `draft: true` preferem o snapshot
  mais novo.
- **Admin UI v1**: campos escalares/relationships têm inputs nativos;
  array/blocks/json/richText são editados como JSON. Localização via
  seletor de locale por documento.
- **Uploads em disco** sob `public/<staticDir>` (adapter in-memory nos
  testes). Sem redimensionamento de imagem (sem dependência nativa) — ponto
  de extensão do `FileStorage`.

## Testes

`__tests__/unit/modules/cms/` cobre domínio (where/validação/locale/query),
repositórios (in-memory + Postgres com spy-db), o pipeline completo do
serviço, auth (login/lockout/API key), storage, o controller REST e o
`cms.config.ts` real. Rodam nos adapters in-memory, sem Postgres.
