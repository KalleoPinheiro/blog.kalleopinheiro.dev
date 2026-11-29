# Testes unitários

```bash
pnpm test
pnpm exec vitest run __tests__/unit/lib/content/schema-and-load.test.ts
pnpm exec vitest run -t "Deve publicar o post migrado"
```

Sem `DATABASE_URL`. Ver [`TESTING.md`](TESTING.md).
