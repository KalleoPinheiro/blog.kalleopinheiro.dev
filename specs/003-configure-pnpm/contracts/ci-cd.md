# Contract: CI/CD Pipeline with pnpm

**Feature**: Configure pnpm as Default Package Manager  
**Context**: GitHub Actions and automated build pipelines  
**Date**: 2026-05-26

---

## Contract Definition

This contract describes how pnpm integrates with CI/CD systems.

### Preconditions

- Repository has pnpm-lock.yaml committed
- GitHub Actions runner or other CI/CD environment with Node.js 18+
- CI/CD configuration uses official pnpm/action-setup action (or equivalent)

### CI/CD Workflow Interface

#### Installation Step

```yaml
- uses: pnpm/action-setup@v2
  with:
    version: 8
- uses: actions/setup-node@v3
  with:
    node-version: 18
    cache: "pnpm"
- run: pnpm install
```

**Expected Behavior**:

- pnpm v8 is installed
- Node.js 18 is available
- pnpm-lock.yaml is restored from cache (if available)
- Dependencies are installed deterministically from pnpm-lock.yaml
- Exit code: 0

#### Build & Test Steps

```yaml
- run: pnpm lint # Linting
- run: pnpm build # Production build
- run: pnpm format --check # Format check (if needed)
```

**Expected Behavior**:

- All commands complete without errors
- Artifacts produced (dist/, .next/, etc.)
- Exit code: 0 for success, non-zero for failure
- CI/CD pipeline fails if any step fails

### Acceptance Criteria

- ✅ CI/CD builds consistently from pnpm-lock.yaml (zero variability)
- ✅ Build time is reasonable (< 5 minutes for blog project)
- ✅ Cache is used to accelerate subsequent builds
- ✅ No npm or yarn lockfiles interfere with pnpm operations
- ✅ CI/CD fails with clear error messages if issues occur

---

## Caching Strategy

**pnpm store location** (CI/CD caching):

- Linux: `~/.pnpm-store`
- macOS: `~/Library/pnpm/store`
- Windows: `%LOCALAPPDATA%/pnpm/store`

**GitHub Actions caching** (automatic with action-setup):

```yaml
cache: "pnpm" # Automatically handles cache key and restore
```

**Cache invalidation triggers**:

- pnpm-lock.yaml changes → Cache invalidated (correct behavior)
- pnpm version changes → Cache invalidated
- Node.js version changes → Cache invalidated

---

## Pull Request Workflow

**Checks performed before merge**:

1. `pnpm install` succeeds
2. `pnpm lint` passes (no lint errors)
3. `pnpm build` succeeds
4. All scripts exit with code 0

**Failure handling**:

- If pnpm-lock.yaml was changed in PR:
  - Verify changes are from pnpm commands (not manual edits)
  - Reject if pnpm-lock.yaml appears manually modified
- If build fails:
  - Display full error logs
  - Link to build logs for investigation

---

## Lock File Integrity

**Validation in CI/CD**:

```bash
# Verify lock file integrity
pnpm install --frozen-lockfile
```

**Purpose**:

- Ensures lockfile matches package.json
- Fails if package.json was changed without updating lockfile
- Prevents accidental dependency changes

**Expected**: All CI/CD installations use `--frozen-lockfile` to ensure consistency

---

## Environment Variables

**Default** (no special env vars needed):

- pnpm uses standard npm registry (registry.npmjs.org)
- All public dependencies available

**If using private registries**:

- Set `.pnpmrc` in repository with auth tokens (via GitHub Secrets)
- Example: `NPM_TOKEN` secret → `.pnpmrc: "//registry.npmjs.org/:_authToken=${NPM_TOKEN}"`

---

## Dependency Cache Size

**Expected cache size**:

- blog project: ~200-500 MB (for all dependencies)
- Scales with number of packages

**Cache retention**:

- GitHub Actions: Default 7-day retention
- Manual cleanup if cache grows too large

---

## Error Handling

| Error                         | Cause                       | Resolution                                           |
| ----------------------------- | --------------------------- | ---------------------------------------------------- |
| Lockfile changed unexpectedly | Manual edit to package.json | Reject PR; ask for proper pnpm command               |
| Cache miss on first run       | New CI runner               | Expected; install takes longer on first run          |
| pnpm action not found         | Outdated workflow           | Update to `pnpm/action-setup@v2`                     |
| EACCES permission denied      | File permissions issue      | Unlikely in standard runners; check user permissions |

---

## Non-Functional Requirements

- **Build Reproducibility**: Same commit produces identical artifacts (across CI runs)
- **Build Time**: < 5 minutes for install + build
- **Cache Efficiency**: 50%+ cache hit rate on subsequent runs
- **Failure Clarity**: Error messages clearly indicate what failed and why
- **Lockfile Stability**: No unexpected version changes between builds
