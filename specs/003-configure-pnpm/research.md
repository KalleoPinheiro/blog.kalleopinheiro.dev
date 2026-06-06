# Research: pnpm Configuration for Next.js 16

**Date**: 2026-05-26  
**Status**: Complete  
**Context**: Migration from npm to pnpm v8+ for blog project

---

## Research Task 1: pnpm Compatibility with Next.js 16

**Decision**: pnpm v8+ is fully compatible with Next.js 16.

**Rationale**:

- pnpm supports workspace protocols and monorepo patterns that Next.js uses
- pnpm's strict dependency resolution is compatible with Next.js's peer dependency handling
- Hot Module Reloading (HMR) in dev mode works identically with pnpm as with npm
- Build caching and turbo integration (used by Next.js) work with pnpm

**Alternatives Considered**:

- npm: Current choice, slower installation, larger disk footprint
- yarn: Mature option, but pnpm has better performance and disk space efficiency

**Sources**: Next.js 16 docs, pnpm v8 compatibility matrix

---

## Research Task 2: Migration Path

**Decision**: Use `pnpm import` from existing npm lockfile for safety.

**Rationale**:

- `pnpm import` converts package-lock.json to pnpm-lock.yaml while preserving exact versions
- Reduces risk of unexpected dependency changes
- Single command with no manual version adjustments
- Post-import, optionally run `pnpm update` to leverage pnpm's optimization

**Alternatives Considered**:

- Fresh `pnpm install`: Cleaner but riskier — could change resolved versions
- Manual conversion: Error-prone, time-consuming

**Steps**:

1. Install pnpm v8+: `npm install -g pnpm@latest`
2. In project root: `pnpm import`
3. Verify pnpm-lock.yaml created and dependencies resolve: `pnpm install`
4. Remove npm lockfile: `rm package-lock.json`
5. Commit pnpm-lock.yaml to version control

---

## Research Task 3: CI/CD Integration

**Decision**: GitHub Actions and modern CI runners support pnpm out-of-the-box.

**Rationale**:

- GitHub Actions has built-in `pnpm/action-setup` action for pnpm caching
- pnpm works with any Node.js runtime (v18+, already required by project)
- Setup is simpler than npm (no .npmrc secrets needed unless using private registries)

**Configuration Pattern** (for .github/workflows/):

```yaml
- uses: pnpm/action-setup@v2
  with:
    version: 8
- uses: actions/setup-node@v3
  with:
    node-version: 18
    cache: 'pnpm'
```

**Alternatives Considered**:

- Manual `npm install -g pnpm`: Works but less reliable, no caching integration
- Staying with npm: Loses performance benefits

---

## Research Task 4: Team Onboarding

**Decision**: Clear setup instructions in README for global pnpm install + project usage.

**Rationale**:

- Global pnpm install is the standard practice
- Works across all team projects without per-project config
- Minimal learning curve: CLI is identical to npm after install

**Setup Instructions**:

1. **Install pnpm globally** (once per dev machine):

   ```bash
   npm install -g pnpm@8
   # or: brew install pnpm (macOS with Homebrew)
   # or: choco install pnpm (Windows with Chocolatey)
   ```

2. **Verify installation**:

   ```bash
   pnpm --version  # Should show v8.x.x or later
   ```

3. **Use pnpm in project**:

   ```bash
   pnpm install          # Install dependencies
   pnpm dev              # Start dev server
   pnpm build && pnpm start  # Production build & start
   ```

**Alternatives Considered**:

- corepack (Node.js built-in): Forces specific pnpm version, adds setup complexity
- Project-local pnpm: Slower, uses more disk, not standard

---

## Summary: Ready for Design Phase

All research tasks completed. No blocking issues identified.

**Key Decisions**:

- ✅ pnpm v8+ is fully compatible with Next.js 16
- ✅ Migration via `pnpm import` is safe and straightforward
- ✅ CI/CD integration is simple with standard GitHub Actions
- ✅ Team onboarding requires only README update + global pnpm install

**Next Phase**: `/speckit-plan` continues with design (data-model.md, contracts, quickstart.md).
