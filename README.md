# blog.kalleopinheiro.dev

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

> Para um passo a passo completo de como rodar localmente e **testar o pipeline
> de curadoria de ponta a ponta**, veja [`docs/RUNNING_AND_TESTING.md`](docs/RUNNING_AND_TESTING.md).
> Para colocar em produção (Supabase + Vercel), veja
> [`docs/PRODUCTION_RUNBOOK.md`](docs/PRODUCTION_RUNBOOK.md).

### Prerequisites

This project uses **pnpm** as the exclusive package manager. If you don't have pnpm installed:

```bash
npm install -g pnpm@8
# or: brew install pnpm (macOS)
# or: choco install pnpm (Windows)
```

Verify installation: `pnpm --version` (should show v8.x or later)

### Setup & Running

1. **Install dependencies**:

   ```bash
   pnpm install
   ```

2. **Set up the local database** (Docker Postgres):

   ```bash
   cp .env.example .env.local   # provides DATABASE_URL + admin/seed vars
   pnpm db:up                   # start Postgres (docker compose)
   pnpm db:migrate              # apply Drizzle migrations
   pnpm db:seed                 # idempotent seed (curated posts + admin)
   ```

   The app reads `DATABASE_URL` at runtime and **fails fast** if it is missing —
   there is no silent in-memory fallback. For a quick run without Postgres (e.g.
   tests/local demos) opt into the in-memory adapter explicitly with
   `USE_IN_MEMORY=true pnpm dev`.

3. **Run the development server**:

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

4. **Available scripts**:

   ```bash
   pnpm build      # Build for production
   pnpm start      # Start production server
   pnpm lint       # Check code with Biome
   pnpm format     # Auto-format code with Biome
   pnpm db:up      # Start local Postgres (docker compose)
   pnpm db:down    # Stop local Postgres
   pnpm db:migrate # Apply Drizzle migrations
   pnpm db:seed    # Run the idempotent seed
   pnpm db:reset   # Recreate the DB volume, migrate and seed (destructive)
   ```

## Testing

This project uses **Vitest** for unit tests and **Cypress** for E2E tests.

### Local Testing

**Run all tests (unit + E2E) with automatic server management**:

```bash
pnpm test:ci
```

This command:

1. Builds the Next.js app
2. Starts dev server in background
3. Runs unit tests with coverage (enforces ≥80%)
4. Runs E2E tests in headless mode
5. Cleans up server on completion
6. Exits with code 0 (pass) or 1 (fail)

**Run individual test suites**:

```bash
pnpm test              # Unit tests (watch mode: pnpm test:watch)
pnpm test:coverage     # Unit tests with coverage report
pnpm test:e2e          # E2E tests (headless: pnpm test:e2e, interactive: pnpm test:e2e:open)
```

### GitHub Actions CI

Tests run automatically on push and pull request:

- **Unit Tests** (`.github/workflows/test-unit.yml`): Runs unit tests + coverage check (≥80%), ~2 minutes
- **E2E Tests** (`.github/workflows/test-e2e.yml`): Starts dev server, runs E2E tests headless, ~5 minutes

Both workflows run independently and in parallel. Failures are clearly reported in GitHub Actions logs.

### Coverage Requirements

- **Minimum coverage**: 80% (enforced by `pnpm test:coverage`)
- **Reports**: Coverage reports available in GitHub Actions artifacts (codecov)

### Troubleshooting Tests

**Port 3000 already in use**:

```bash
lsof -ti:3000 | xargs kill    # Kill process on port 3000
pnpm test:ci                   # Retry
```

**E2E tests timeout**:

- Health check timeout: 30 seconds max
- If server doesn't start: Check build output in logs
- Flaky tests: Cypress has retry tolerance configured

**Coverage threshold fails**:

- Check coverage report: `open coverage/index.html`
- Write more tests for uncovered lines

**Note**: This project uses pnpm exclusively. Do not use `npm install`, `yarn install`, or `bun install`.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Managing Dependencies

Use pnpm for all dependency management:

```bash
pnpm add package-name           # Add production dependency
pnpm add -D package-name        # Add dev dependency
pnpm remove package-name        # Remove dependency
pnpm update                     # Update all dependencies
```

After any dependency changes, commit the updated `pnpm-lock.yaml` file:

```bash
git add pnpm-lock.yaml package.json
git commit -m "chore: update dependencies"
```

For more details, see the [pnpm quickstart guide](specs/003-configure-pnpm/quickstart.md).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Troubleshooting

**pnpm command not found**:

- Install pnpm globally: `npm install -g pnpm@8`
- Verify: `pnpm --version`

**Dependencies not installing**:

- Clear and reinstall: `rm -rf node_modules pnpm-lock.yaml && pnpm install`
- Check for disk space and network connectivity

**Scripts not working**:

- Verify you're using pnpm: `pnpm dev` (not `npm run dev`)
- Check that dependencies installed: `pnpm ls`

**Lockfile conflicts**:

- Always use pnpm for dependency changes
- Never manually edit `pnpm-lock.yaml`
- After pulling changes: `pnpm install`

For more detailed troubleshooting, see the [pnpm quickstart guide](specs/003-configure-pnpm/quickstart.md).

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
