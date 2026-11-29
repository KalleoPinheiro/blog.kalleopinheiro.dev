# Testes

Vitest cobre `src/lib` e `src/components`. Playwright cobre a home, o post
migrado e o tema, em `e2e/blog.spec.ts`.

```bash
pnpm test
pnpm test:coverage
pnpm test:e2e
```

Nomes no estilo `Dado …` / `Deve …`. Não há banco: um teste de conteúdo ou
lê `content/posts` ou usa um diretório temporário.

O gate de cobertura está no `vitest.config.ts` (85% linhas, funções e
statements; 75% branches). O render MDX (`src/lib/content/render-body.tsx`)
fica fora do gate — `pnpm build` e `pnpm check:links` é que provam que o post
sai no HTML, no RSS e na imagem OG.
