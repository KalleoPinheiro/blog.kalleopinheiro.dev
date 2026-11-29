# Produção

O site é a Vercel servindo o build estático de `main`. Não há Supabase, cron
nem variável obrigatória.

## DNS e acesso público

O domínio `blog.kalleopinheiro.dev` já está registrado. Falta:

1. Apontar o DNS do domínio para o projeto na Vercel (registro que a Vercel
   indicar ao adicionar o domínio em Project → Settings → Domains).
2. Desligar a **Deployment Protection** no deployment de produção (Settings →
   Deployment Protection). Com ela ligada, o site público pede login da Vercel
   e o leitor não entra. Previews de PR podem continuar protegidos.

Quem faz isso é o dono da conta. O repositório não altera DNS.

## Limpeza do deploy anterior

O código em `main` antes desta mudança usava Postgres (Supabase), auth, Web
Push, Telegram, rotinas e chaves de LLM. Pode sair:

- Na Vercel, apagar as environment variables que sobraram: `DATABASE_URL`,
  `AUTH_SECRET`, `AUTH_ADMIN_EMAIL`, `AUTH_ADMIN_PASSWORD`, `ROUTINES_API_KEY`,
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CMS_STORAGE_BUCKET`,
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `ANTHROPIC_API_KEY`,
  `CLAUDE_CODE_OAUTH_TOKEN`, `SITE_URL` e qualquer `ROUTINE_*`.
- Pausar ou apagar o projeto Supabase. Os dados da curadoria e do CMS não são
  mais lidos. A tag `legacy-curation` guarda o código, não o banco.
- Remover um cron da Vercel, se ainda existir um disparando `/api/routines/*`.
  O workflow `.github/workflows/routines-daily.yml` saiu do repositório.

## Conferir depois do deploy

- `https://blog.kalleopinheiro.dev/` abre sem login.
- `/posts/rsc-mental-model` mostra o texto.
- `/sitemap.xml`, `/robots.txt`, `/rss.xml` e
  `/posts/rsc-mental-model/opengraph-image` respondem.
- O RSS traz o corpo do artigo (`content:encoded`), não só o excerpt.
