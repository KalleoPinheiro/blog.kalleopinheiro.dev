# E2E

```bash
pnpm test:e2e
```

O Playwright sobe `pnpm dev` em `http://localhost:3000`. Não precisa de banco
nem de usuário admin. Fora do CI de propósito — o CI faz `pnpm check:links`
contra o build de produção.
