# Rodar e testar

Pré-requisito: Node 22+ e pnpm 11 (`corepack`). Sem Docker e sem `.env`.

```bash
pnpm install
pnpm dev
```

Abre `http://localhost:3000`. O post publicado é
`/posts/rsc-mental-model`. Um arquivo com `status: draft` aparece aqui e no
preview da Vercel, e some em `pnpm build && pnpm start` (produção).

## Checagens

```bash
pnpm lint
pnpm lint:md
pnpm typecheck
pnpm content:validate
pnpm test
pnpm test:coverage
pnpm build
pnpm start          # outro terminal
pnpm check:links    # sitemap, post, RSS, OG, 404
```

`pnpm test:e2e` sobe o `next start` (precisa de um `pnpm build` antes) e
abre o Chromium do Playwright. Se o binário não estiver no cache, aponte
`PW_CHROMIUM_EXECUTABLE`.

`pnpm content:validate` rejeita frontmatter inválido, slug/data que não batem
com o nome do arquivo, MDX que não compila, `content/sources.yml` quebrado e
arquivo social fora de `linkedin.md` / `x-thread.md`.

## Cobertura

O gate do Vitest cobre `src/lib` e `src/components` (o render MDX e o mapa de
componentes ficam de fora — o build e o `check:links` exercitam o post).
Limiares: 85% em linhas, funções e statements; 75% em branches.
