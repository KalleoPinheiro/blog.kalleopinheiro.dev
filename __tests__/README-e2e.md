# Testes E2E (Playwright)

Fluxos completos de usuário contra o app real: os specs vivem em **`e2e/`**
(raiz do repo) e rodam com **Playwright**, que **sobe o dev server sozinho**
(`webServer` no `playwright.config.ts`).

## Rodando

Pré-requisitos: Postgres de pé e migrado, envs exportadas, porta 3000 livre.

```bash
pnpm db:up && pnpm db:migrate

export DATABASE_URL=postgresql://blog:blog@localhost:5432/blog
export AUTH_SECRET=dev-secret
export AUTH_ADMIN_EMAIL=admin@blog.dev
export AUTH_ADMIN_PASSWORD=uma-senha-forte
export ROUTINES_API_KEY=dev-key

pnpm db:seed          # garante o admin no banco
pnpm test:e2e         # headless
pnpm test:e2e:open    # UI interativa do Playwright
```

Primeira vez na máquina: `pnpm exec playwright install chromium`. Em
ambientes com Chromium pré-instalado, aponte
`PW_CHROMIUM_EXECUTABLE=/caminho/para/chromium` em vez de baixar.

## O que é coberto

| Spec | Cobre |
| --- | --- |
| `api-public.spec.ts` | Leituras anônimas + exceções (401/404/400/405, where inválido, JSON malformado) |
| `crud-categories.spec.ts` | CRUD completo + slug inválido/duplicado (400 com issues) |
| `crud-pages.spec.ts` | CRUD, required (400), auto-slug, relationship, update parcial |
| `crud-users.spec.ts` | CRUD + sem senha/senha curta/e-mail duplicado/role inválido |
| `crud-media.spec.ts` | Upload multipart, mime não permitido, sem arquivo, delete |
| `drafts-versions.spec.ts` | Rascunho invisível ao público, draft sobre publicado, publish, histórico e restore |
| `localization.spec.ts` | Escrita pt/en, leitura por locale, fallback, `locale=all` |
| `cms-auth.spec.ts` | Login/logout/me, credenciais erradas (401), lockout (423), API key (self/403) |
| `admin-ui.spec.ts` | Login, dashboard do CMS, criar/editar/excluir pelo formulário, erro de validação visível, global |
| `blog-classic.spec.ts` | Sanidade do blog: home e healthcheck |

`e2e/helpers.ts` centraliza o reset do banco (TRUNCATE das 12 tabelas), o
re-seed do admin e o login pela UI.

## Convenções

- Banco compartilhado ⇒ specs rodam com `workers: 1`; cada spec limpa o
  estado que precisa via helpers (não dependa de ordem entre specs).
- Asserções sobre a API usam o contexto autenticado do browser
  (`page.evaluate(fetch)`) — os cookies da sessão valem para o mesmo origin.
- Cenários de exceção são parte do contrato: todo CRUD testa também os
  caminhos de erro (validação, permissão, inexistente).

## Troubleshooting

| Sintoma | Solução |
| --- | --- |
| Timeout ao subir o servidor | porta 3000 ocupada: `lsof -ti:3000 \| xargs kill` |
| Navegador não encontrado | `pnpm exec playwright install chromium` |
| Falhas de login nos specs | rode `pnpm db:seed` com `AUTH_ADMIN_EMAIL/PASSWORD` exportados |
| Relatório detalhado | `pnpm exec playwright show-report` |
