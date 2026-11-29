# CI

Um job de lockfile (só `pnpm-lock.yaml`) e um job `verify`:

1. Node 24, pnpm 11.9.0, `pnpm install --frozen-lockfile`
2. `pnpm lint`, `pnpm lint:md`
3. `pnpm content:validate` — frontmatter, compilação MDX, `sources.yml`, social
4. `pnpm test:coverage`
5. `pnpm build` — sem variáveis de ambiente da aplicação
6. `pnpm typecheck`
7. Playwright contra `next start` (o build de produção)
8. `pnpm check:links` no mesmo servidor (sitemap, post, RSS, imagem OG, 404)

Não há Postgres nem segredo.
