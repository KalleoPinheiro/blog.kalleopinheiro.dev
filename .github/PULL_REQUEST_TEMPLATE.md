# Pull Request

## Summary

<!-- O que este PR faz, e por quê? -->

## Post (se este PR adiciona ou edita um MDX)

- [ ] As fontes usadas estão no frontmatter `sources` (título, URL, publisher, data)
- [ ] O texto tem opinião do autor, não é só resumo do que foi lido
- [ ] O preview da Vercel foi lido de ponta a ponta
- [ ] As versões sociais estão em `content/social/<slug>/` (`linkedin.md`, `x-thread.md`), ou o PR diz que não há

## Código (se este PR mexe em `src/` ou na ferramenta)

- [ ] Testes cobrem o comportamento novo; o gate de cobertura segue de pé (`pnpm test:coverage`)
- [ ] `pnpm lint` e `pnpm lint:md` passam
- [ ] `pnpm content:validate` passa
- [ ] Docs atualizados quando a estrutura ou o jeito de publicar mudou (`README.md`, `AGENTS.md`)
