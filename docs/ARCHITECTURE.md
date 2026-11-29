# Arquitetura

Blog estático. O conteúdo mora em `content/`; o Next gera as páginas no build.
Não há banco, autenticação, CMS nem rotinas.

O sistema anterior (curadoria com IA, CMS, Postgres) está na tag
`legacy-curation`.

## Fluxo

```text
content/posts/YYYY-MM-DD-slug.mdx
        │  Zod (src/lib/content/schema.ts) + nome do arquivo
        ▼
  PostDocument (src/lib/content/load.ts)
        │  só status: published em produção
        ▼
  /, /posts/[slug], /tags, /sitemap.xml, /robots.txt, /rss.xml
```

`content/social/<slug>/` e `content/sources.yml` não entram nesse fluxo. O
primeiro é texto de acompanhamento para o autor; o segundo é referência para
um radar que vive fora do repositório.

## Onde as coisas ficam

```text
content/posts/     MDX publicado (ou rascunho)
content/social/    linkedin.md e x-thread.md, não renderizados
content/sources.yml
src/app/           rotas: home, post, tags, sobre, sitemap, robots, llms.txt, RSS, OG
src/components/    wrappers do @still-void/ui (next/link onde a lib emite <a>)
src/lib/content/   schema, loader, RSS, SEO, render MDX
src/lib/site.ts    URL canônica e links do autor — única fonte
scripts/           validate-content.ts e check-links.ts
```

A URL do site é `https://blog.kalleopinheiro.com.br`, constante em
`src/lib/site.ts`. O build não lê ambiente.

`/llms.txt` é gerado no build a partir dos posts publicados (o excerpt é o
resumo de tema e ângulo). `/robots.txt` declara Content Signals
(`search=yes`, `ai-input=yes`, `ai-train=no`). A busca é um índice estático
em `/search-index.json`, consultado no cliente com MiniSearch. Rascunhos não
entram em nenhum dos três.

## Render

O MDX da página compila em tempo de build com `next-mdx-remote/rsc`. Código
entra como fence (`title`, `highlight`): o compilador RSC descarta o filho de
um `<CodeBlock>` quando o exemplo contém JSX.

O RSS leva o corpo inteiro em HTML (`content:encoded` e `description`). Esse
HTML é gerado por `scripts/write-rss-html.ts` antes do `next build`, fora do
bundle — o App Router recusa `react-dom/server`. O arquivo
`src/lib/content/generated-rss.json` é produto de build e não vai para o git.

Rascunhos entram no build quando `VERCEL_ENV` é `preview` ou `development`, ou
quando `NODE_ENV` não é `production`.

## Visual

Tokens e componentes vêm de `@still-void/ui`. `src/app/globals.css` só aliasa
`--text`, `--surface` e afins para `--sv-*`, mais a paleta do highlighter
(`--tok-*`), que a lib não tem. Link de post usa as recipes da lib em volta de
`next/link`.
