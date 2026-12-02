# Lista de e-mail

O blog não coleta e-mail. A seção "Acompanhe" na sidebar aponta para o RSS
(`/rss.xml`) e para o LinkedIn do autor.

## Como ligar um provedor

Quando existir um endpoint de inscrição:

1. Troque os links da seção "Acompanhe" em `src/components/Sidebar.tsx` por um
   formulário cujo `action` seja a URL HTTPS do provedor.
2. Não use `action="#"`. Esse valor não inscreve ninguém.
3. Mantenha o texto honesto até o endpoint responder de verdade.
4. Se o `action` for de outra origem, ajuste `form-action` no CSP em
   `src/lib/security-headers.ts`. Hoje ele vale `'self'`.

Este repositório não cria conta em provedor.
