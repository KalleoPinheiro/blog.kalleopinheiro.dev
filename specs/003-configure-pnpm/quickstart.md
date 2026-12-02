# Developer Quickstart: Using pnpm

**Feature**: Configure pnpm as Default Package Manager  
**Date**: 2026-05-26

---

## One-Time Setup

### Install pnpm Globally

Run this command **once** on your development machine:

```bash
# Via npm (if you have npm installed)
npm install -g pnpm@8

# Or via Homebrew (macOS)
brew install pnpm

# Or via Chocolatey (Windows)
choco install pnpm

# Or via winget (Windows)
winget install pnpm

# Or download from: https://pnpm.io/installation
```

**Verify Installation**:

```bash
pnpm --version
# Should output: 8.x.x or later
```

---

## Daily Development Workflow

### 1. Clone and Install

```bash
git clone <repo-url>
cd blog
pnpm install  # Install all dependencies
```

### 2. Start Development Server

```bash
pnpm dev
# Starts Next.js dev server on http://localhost:3000
```

### 3. Add a New Dependency

```bash
pnpm add package-name          # Production dependency
pnpm add -D package-name       # Dev-only dependency
```

After adding dependencies:

```bash
git add pnpm-lock.yaml package.json
git commit -m "feat: add package-name"
```

### 4. Update Dependencies

```bash
pnpm update package-name       # Update one package
pnpm update                    # Update all packages
```

### 5. Remove a Dependency

```bash
pnpm remove package-name
```

After removal:

```bash
git add pnpm-lock.yaml package.json
git commit -m "feat: remove unused package-name"
```

### 6. Run Project Scripts

```bash
pnpm dev       # Start development server
pnpm build     # Build for production
pnpm start     # Run production build
pnpm lint      # Run Biome linter
pnpm format    # Auto-format code with Biome
```

---

## Common Tasks

### Install from Scratch (after lockfile changes)

```bash
pnpm install
```

### Clean Install (remove node_modules and reinstall)

```bash
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### Check Installed Versions

```bash
pnpm ls              # List all dependencies
pnpm ls next         # Show next.js and its deps
```

### Lock Dependency Versions

```bash
# pnpm-lock.yaml automatically records exact versions
# No additional action needed
```

### Install Specific Version

```bash
pnpm add package-name@16.0.0  # Install exact version
pnpm add package-name@^16.0   # Install compatible version
```

---

## CI/CD Workflow

In GitHub Actions or other CI runners:

```yaml
- name: Install pnpm
  uses: pnpm/action-setup@v2
  with:
    version: 8

- name: Install dependencies
  run: pnpm install

- name: Build
  run: pnpm build

- name: Lint
  run: pnpm lint
```

---

## Troubleshooting

### Issue: Command not found: pnpm

**Solution**: Install pnpm globally (see "One-Time Setup" above).

### Issue: Dependency conflicts during install

**Solution**:

```bash
pnpm install --force  # Install with forced resolution
```

If that doesn't work, check peer dependency constraints in package.json.

### Issue: node_modules is huge

**Solution**: This is normal with pnpm. pnpm stores dependencies more efficiently than npm, but they still take space. Use `.gitignore` to exclude node_modules (already configured).

### Issue: Script fails after pnpm install

**Solution**:

1. Ensure you're using pnpm v8+: `pnpm --version`
2. Try clean install: `rm -rf node_modules pnpm-lock.yaml && pnpm install`
3. Check that all required binaries exist: `ls node_modules/.bin`

---

## Best Practices

✅ **DO**:

- Use `pnpm add/remove/update` for dependency changes (never edit package.json directly)
- Commit `pnpm-lock.yaml` after every dependency change
- Run `pnpm install` after pulling changes that modified pnpm-lock.yaml
- Use consistent pnpm version across team (v8+)

❌ **DON'T**:

- Use `npm install` or `yarn install` (breaks lock consistency)
- Manually edit pnpm-lock.yaml (let pnpm manage it)
- Delete node_modules folder manually unless doing clean install
- Mix npm, yarn, and pnpm in the same project

---

## Reference Commands

| Task               | Command                                              |
| ------------------ | ---------------------------------------------------- |
| Install all deps   | `pnpm install`                                       |
| Add production dep | `pnpm add package@version`                           |
| Add dev dep        | `pnpm add -D package@version`                        |
| Remove dep         | `pnpm remove package`                                |
| Update all deps    | `pnpm update`                                        |
| Update one dep     | `pnpm update package`                                |
| List deps          | `pnpm ls`                                            |
| Run script         | `pnpm script-name`                                   |
| Clean install      | `rm -rf node_modules pnpm-lock.yaml && pnpm install` |
| Check version      | `pnpm --version`                                     |

---

## More Information

- **pnpm docs**: <https://pnpm.io/>
- **pnpm CLI**: <https://pnpm.io/cli/install>
- **Workspace guide**: <https://pnpm.io/workspaces> (if project expands to monorepo)
