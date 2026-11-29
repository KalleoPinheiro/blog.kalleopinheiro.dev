# Versões sociais

Arquivos desta pasta **não são publicados** no site. São o texto que acompanha
um post quando ele sai no LinkedIn ou numa thread, commitado junto do MDX para
o review do PR não depender de um rascunho solto.

```text
content/social/<slug>/linkedin.md
content/social/<slug>/x-thread.md
```

`<slug>` é o mesmo `slug` do frontmatter do post. Os dois arquivos são
opcionais. Qualquer outro nome falha a validação (`pnpm content:validate`).

- `linkedin.md` — o post do LinkedIn, em markdown simples.
- `x-thread.md` — a thread, um tweet por parágrafo (ou numerada na mão).

O site ignora a pasta. Publicar continua sendo: merge do PR que adiciona o
MDX em `content/posts/`.
