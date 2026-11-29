# Contributing

Thank you for contributing to this project!

## Setup

1. **Clone the repository** and install dependencies with pnpm 11. No database
   and no `.env` are required.

   ```bash
   pnpm install
   pnpm dev
   ```

## Development Workflow

### Running the Development Server

```bash
pnpm dev
```

This starts the Next.js development server at [http://localhost:3000](http://localhost:3000). The page auto-refreshes as you make changes.

### Code Quality

**Linting**:

```bash
pnpm lint
```

**Formatting**:

```bash
pnpm format
```

### Managing Dependencies

**Add a dependency**:

```bash
pnpm add package-name          # Production dependency
pnpm add -D package-name       # Dev-only dependency
```

**Remove a dependency**:

```bash
pnpm remove package-name
```

**Update dependencies**:

```bash
pnpm update                    # Update all packages
pnpm update package-name       # Update specific package
```

**Important**: Always commit `pnpm-lock.yaml` after dependency changes:

```bash
git add pnpm-lock.yaml package.json
git commit -m "chore: update dependencies"
```

## Git Workflow

1. **Create a feature branch** from `main`:

   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** and test locally:

   ```bash
   pnpm dev       # Start dev server
   pnpm lint      # Check code quality
   pnpm format    # Format code
   ```

3. **Commit with semantic messages**:

   ```bash
   git commit -m "feat: add new feature"
   git commit -m "fix: resolve issue #123"
   git commit -m "docs: update README"
   ```

   Allowed prefixes: `feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`, `perf:`

4. **Push and create a pull request**:

   ```bash
   git push origin feature/your-feature-name
   ```

## Definition of Done

A change is "done" when, in addition to passing CI:

- **Tests** cover the new behavior (TDD) and the coverage gate holds
  (`pnpm test:coverage`).
- **Lint** passes for code (`pnpm lint`) and docs (`pnpm lint:md`). Content
  changes also pass `pnpm content:validate`.
- **Docs are updated in the same PR** when the change affects how the site is
  structured or how a post is published (`README.md`, `AGENTS.md`).

The pull request template surfaces this checklist on every PR.

## Package Manager

**This project uses pnpm exclusively**. Do not use `npm install`, `yarn install`, or `bun install`.

- **Why pnpm?** Faster installation, better disk usage, strict dependency management
- **What to do if you use npm/yarn?** Delete `node_modules` and run `pnpm install`

For more information about pnpm, see the [official documentation](https://pnpm.io) or the [project quickstart guide](specs/003-configure-pnpm/quickstart.md).

## Continuous Integration

This project uses GitHub Actions for automated testing and validation:

- **Lockfile Validation**: Ensures only `pnpm-lock.yaml` is present (no npm or yarn lockfiles)
- **Frozen Lockfile Install**: CI uses `pnpm install --frozen-lockfile`
- **Verify**: lint, markdown lint, content schema, unit tests with coverage, production build, typecheck, and an internal link check

### CI Workflow Details

The CI workflow (`.github/workflows/ci.yml`) uses Node 24 and pnpm 11. It does
not start Postgres and does not need secrets. See
[`.github/workflows/ENVIRONMENT.md`](.github/workflows/ENVIRONMENT.md).

### Pre-push Checks

Before pushing, run locally to catch issues early:

```bash
pnpm build     # Verify build succeeds
pnpm lint      # Verify code passes linting
```

If CI fails, check:

- Did you use `pnpm` for all dependency changes? (not `npm` or `yarn`)
- Is `pnpm-lock.yaml` committed after dependency changes?
- Did you delete or create accidental npm/yarn lockfiles?

## Code Style

- **Language**: TypeScript (strict mode enabled)
- **Formatting**: Biome auto-format (`pnpm format`)
- **Linting**: Biome checks (`pnpm lint`)
- **Indentation**: 2 spaces

All code must pass `pnpm lint` and `pnpm format` before committing.

## Building for Production

```bash
pnpm build       # Build Next.js app
pnpm start       # Start production server
```

## Questions?

- Check the [main README](README.md) for setup instructions
- See the [pnpm quickstart guide](specs/003-configure-pnpm/quickstart.md) for package management details
- Review [CLAUDE.md](CLAUDE.md) for project principles and standards
