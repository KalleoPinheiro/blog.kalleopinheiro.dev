# Feature Specification: migrar o blog para `@still-void/ui`

**Feature Branch**: `claude/still-void-npm-migration-gdlu0k` — designada pela
tarefa que originou este trabalho, e por isso reportada aqui como está, sem o
prefixo `feature/***` que `CLAUDE.md` pede para branches escolhidas pelo
contribuidor.
**Created**: 2026-08-01
**Status**: Implementado
**Spec version**: 1.0.0

## 1. Contexto

O design system **Still Void** nasceu como protótipo dentro deste repositório:
os tokens em `src/app/globals.css` e os componentes em `src/components/*.tsx`.
Ele foi extraído para um repositório próprio
([KalleoPinheiro/still-void](https://github.com/KalleoPinheiro/still-void)) e
publicado no npm como
[`@still-void/ui`](https://www.npmjs.com/package/@still-void/ui) (MIT, releases
automatizados via Changesets).

A partir daí o blog e a lib passaram a ser cópias divergentes da mesma coisa, e
a lib já tinha corrigido problemas que o protótipo ainda carregava. Esta
migração faz o blog **consumir a lib como dependência npm**, virando o primeiro
consumidor real dela.

O que tornou a migração incremental: a lib namespaceia tudo (`--sv-*`, `.sv-*`),
então não houve uma única colisão com os tokens do protótipo (`--bg`, `--text`,
`.gradient-border`).

## 2. Escopo

**Dentro:** o blog público — chrome (header/footer/logo), home, listagem por
tag, página de post, e a tipografia de artigo.

**Fora:** `src/components/admin/*`, `src/app/admin/*` e o CMS. A lib não tem
componentes de admin; essas telas seguem no Tailwind + tokens legados, que agora
resolvem para `--sv-*` pela camada de alias.

## 3. Decisões

### D1 — Componentes com link usam recipes, não os componentes React

`Logo`, `Header`, `PostCard`, `FeaturedPostCard` e `Footer` da lib renderizam
`<a href>` puro e não expõem `as`/`asChild`. Usá-los direto custaria prefetch e
navegação client-side justamente na listagem de posts.

**Decisão:** componentes com link viram wrappers locais finos que usam as
*recipes* da lib (`postCard()`, `headerClasses`, `footerClasses`, …) por dentro
de `next/link`. Zero CSS duplicado, roteamento do Next preservado. Todo o resto
vem direto de `@still-void/ui/react` e `/react/client`.

*Alternativa descartada:* abrir issue upstream pedindo `asChild` e esperar uma
nova versão — bloquearia a migração sem ganho real, já que as recipes existem
exatamente para esse caso.

### D2 — Tokens legados viram alias, o admin não é reescrito

`globals.css` deixou de declarar valores literais e passou a derivar de
`--sv-*` (`--text: var(--sv-text)`). Os ~26 arquivos do admin continuam
funcionando sem serem tocados, e existe uma única fonte de verdade para as
cores.

**Exceção deliberada:** as *utilities* legadas (`.gradient-border`,
`.card-hover`, `.glass`, `.skeleton`) **não** são alias das `sv-*`. A versão da
lib tem outra geometria (borda diagonal tingida pelo acento, mais `background` e
`border-radius` próprios) e mora fora de `@layer`, então venceria as utilities
do Tailwind v4 e quebraria o `rounded-full`/`rounded-md` do admin. Elas seguem
locais, já consumindo os tokens da lib. O blog público usa as classes `sv-*` de
verdade, pelas recipes.

### D3 — O highlighting de código continua sendo do blog

A lib removeu o tokenizador de propósito: o `CodeBlock` recebe markup pronto
pela prop `rendered`. O tokenizador por regex foi extraído para
`src/components/code-highlight.ts` — agora testável como função pura, e o
`CodeBlock` virou Server Component (só o `CopyButton` hidrata).

Fica em `src/components/`, não em `src/lib/`: esse tokenizador é lógica real
(um parser por regex), e `src/lib/` é reservado a adaptadores finos que só
reformatam tipos do domínio para a UI (convenção pré-existente, ver "`src/lib`
vs `src/modules`" em `AGENTS.md`).

### D4 — Duas coisas ficam para trás de propósito: a paleta do tokenizer e a apresentação do `CodeBlock`

O tokenizador (D3) e a linha de código com gutter/destaque (`src/components/CodeBlock.tsx`)
são, estritamente, "novo estilo do blog público" — que a regra geral desta spec
manda ir para a lib, não para este repositório. Elas ficam aqui mesmo assim
porque mover qualquer uma das duas exige publicar uma versão nova de
`@still-void/ui`, num repositório separado
([KalleoPinheiro/still-void](https://github.com/KalleoPinheiro/still-void)),
o que está fora do escopo desta PR. O sintoma (estilo local) é aceito
enquanto a causa (lib sem conceito de code-token e sem recipe de linha de
código) não for resolvida upstream.

## 4. Modelo de container

`.sv-header`, `.sv-hero` e `.sv-footer` **não centralizam** — a lib deixa o
container para o consumidor (só `.sv-layout` tem `max-width`). Header e footer
são compostos em duas camadas: o elemento externo é full-bleed (o vidro e a
borda atravessam a viewport) e o interno carrega a classe da lib limitada aos
1200px do blog.

## 5. Correções colhidas da lib

- Contraste WCAG AA em `--text-3` (`#5a5a66` → `#83838f` no escuro) e a camada
  `accentsInk` para acento usado como texto, incluindo o anel de foco.
- `<ThemeScript>` no `<head>`: acaba o flash de tema errado para visitante
  recorrente, que existia antes.
- `CategoryPill` operável por teclado quando interativo.
- `ReadingProgress` dirigido por CSS var com rAF, em vez de re-render do React a
  cada frame de scroll.
- `next-themes` deixou de ser dependência.

## 6. Bug corrigido no caminho

O tokenizador do protótipo encadeava seis `.replace()` sequenciais, e cada passe
enxergava o markup emitido pelos anteriores. Como `class` está na lista de
palavras-chave, o passe de keywords reescrevia o `class="tok-str"` do passe de
strings e produzia HTML quebrado
(`<span <span class="tok-key">class</span>="tok-str">`) em qualquer linha com
string, número ou comentário — ou seja, quase todas.

Reescrito como um passe único com alternativas nomeadas, consumindo cada
caractere uma só vez. O teste que expôs o bug está em
`__tests__/unit/components/code-highlight.test.ts`.

## 7. Critérios de aceite

- [x] `@still-void/ui` é dependência; `next-themes` foi removido.
- [x] Nenhum valor de cor do design system é declarado no repositório — todos
      derivam de `--sv-*`.
- [x] Navegação entre posts continua client-side (sem full reload).
- [x] Admin e CMS renderizam sem alteração.
- [x] Tema alterna e persiste; sem flash de tema errado ao recarregar.
- [x] `pnpm lint`, `pnpm lint:md`, `pnpm test`, `pnpm build` e `pnpm test:e2e`
      passam.
- [x] Cada wrapper tem teste cobrindo a classe `sv-*` e o `href` do `next/link`.
