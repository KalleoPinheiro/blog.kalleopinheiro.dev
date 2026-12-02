# blog.kalleopinheiro.com.br

Blog pessoal estático. Os posts são arquivos MDX no repositório; publicar é
mergear o pull request. A curadoria de pautas acontece fora daqui.

O visual continua o design system
[**Still Void**](https://github.com/KalleoPinheiro/still-void), consumido como
[`@still-void/ui`](https://www.npmjs.com/package/@still-void/ui).

O pipeline de curadoria com IA, o CMS e o Postgres foram removidos. O código
anterior está na tag [`legacy-curation`](https://github.com/KalleoPinheiro/blog.kalleopinheiro.dev/releases/tag/legacy-curation).

## Stack

| Camada    | Tecnologia                                        |
| --------- | ------------------------------------------------- |
| Framework | Next.js 16 (App Router, React 19, React Compiler) |
| Linguagem | TypeScript (strict)                               |
| Conteúdo  | MDX + Zod, validado no build                      |
| Estilo    | `@still-void/ui` + Tailwind CSS v4                |
| Testes    | Vitest + Playwright                               |
| Lint      | Biome + markdownlint                              |
| Pacotes   | pnpm                                              |

Não há banco, nem variáveis de ambiente, nem segredos. `pnpm dev` e
`pnpm build` rodam sem `.env`.

## Escrever e publicar um post

1. Crie `content/posts/YYYY-MM-DD-slug.mdx`. A data e o slug do nome do
   arquivo têm de bater com o frontmatter.
2. Preencha o frontmatter (o schema está em `src/lib/content/schema.ts`):

   ```yaml
   title: Título
   slug: titulo
   date: "2026-05-12" # ISO, de preferência entre aspas
   updated: "2026-06-01" # opcional
   status: published # draft | published — draft não entra em produção
   category: dev # ia, prompt, dev, arch, ts, carreira, fde
   tags: [React]
   excerpt: Uma ou duas frases.
   cover: /covers/titulo.png # opcional
   canonical: https://example.com/original # opcional
   sources: # opcional
     - title: Nome
       url: https://example.com/artigo
       publisher: Editora
       date: "2026-04-01"
   series: Nome da série # opcional
   lang: pt-BR # padrão
   ```

3. O corpo é MDX. Componentes: `Lead`, `H2` (com `id`), `Callout`
   (`note` | `warn` | `aha`), `InlineCode`. Código entra como fence — o
   compilador MDX do RSC descarta o filho de um `<CodeBlock>` quando o
   exemplo contém JSX:

   ````md
   ```tsx title="app/page.tsx" highlight=7
   export const x = 1;
   ```
   ````

   `highlight` aceita linhas separadas por vírgula (`highlight=2,7`).
   Headings markdown `##` também entram no sumário.
4. Opcional, e **não renderizado**: `content/social/<slug>/linkedin.md` e
   `content/social/<slug>/x-thread.md`. Convenção em
   [`content/social/README.md`](content/social/README.md).
5. Abra um PR. A Vercel gera o preview — leia o texto lá.
6. O merge em `main` publica. Só `status: published` aparece no site de
   produção. `draft` aparece no `pnpm dev` e no preview (`VERCEL_ENV=preview`).

`content/sources.yml` é a lista de feeds do radar externo. O site não lê esse
arquivo; o CI só garante que o YAML continua válido.

## Como rodar

```bash
pnpm install
pnpm dev    # http://localhost:3000
pnpm build && pnpm start
```

## Testes e checagens

```bash
pnpm lint              # Biome
pnpm lint:md           # markdownlint
pnpm typecheck         # tsc --noEmit
pnpm content:validate  # frontmatter, MDX, sources.yml, social/
pnpm test              # Vitest
pnpm test:coverage     # gate de cobertura (85% linhas/funções/statements, 75% branches)
pnpm test:e2e          # Playwright
pnpm check:links       # com o site no ar (pnpm start), confere sitemap, post, RSS e OG
```

## Deploy

Produção é a Vercel, sem Supabase, em
`https://blog.kalleopinheiro.com.br`. O domínio `blog.kalleopinheiro.dev` não
existe. A Deployment Protection do deployment de **produção** precisa estar
desligada — senão o site público pede login. O passo a passo, incluindo a
limpeza das envs antigas, está em
[`docs/PRODUCTION_RUNBOOK.md`](docs/PRODUCTION_RUNBOOK.md).
