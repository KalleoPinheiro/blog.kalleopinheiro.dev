# Contract: Local Development Workflow with pnpm

**Feature**: Configure pnpm as Default Package Manager  
**Context**: Developer machine setup and daily development  
**Date**: 2026-05-26

---

## Contract Definition

This contract describes the expected behavior and interface for pnpm in local development.

### Preconditions

- pnpm v8+ is installed globally on developer machine
- Repository has been cloned and contains pnpm-lock.yaml
- Node.js 18+ is available

### Expected Behavior

#### Installation Interface

```bash
pnpm install
```

**Output**:

- All dependencies resolved and installed in node_modules/
- pnpm-lock.yaml is present and valid
- No errors or warnings about peer dependencies (unless expected)
- Exit code: 0

**Failure Cases**:

- Exit code non-zero → Installation failed; developer must resolve errors
- Peer dependency warnings → May be expected; developer consults CLAUDE.md

#### Dependency Management Interface

```bash
# Add dependency
pnpm add [name@version] [-D for dev]

# Remove dependency  
pnpm remove [name]

# Update dependencies
pnpm update [optional: name]
```

**Postconditions** (after each command):

- pnpm-lock.yaml is updated
- package.json reflects the change
- Dependencies are installed in node_modules/
- Exit code: 0
- Developer commits changes to pnpm-lock.yaml and package.json

#### Script Execution Interface

```bash
pnpm dev      # Start development server
pnpm build    # Build for production
pnpm start    # Run production server
pnpm lint     # Run code linter
pnpm format   # Auto-format code
```

**Expected Behavior**:

- Script executes as defined in package.json
- Exit code reflects script success/failure
- STDOUT/STDERR contain appropriate logs/errors
- All npm scripts remain accessible via pnpm

### Acceptance Criteria

- ✅ `pnpm install` on a fresh clone installs all dependencies without errors
- ✅ All npm scripts work identically via pnpm (pnpm dev, pnpm build, etc.)
- ✅ Adding/removing dependencies updates pnpm-lock.yaml correctly
- ✅ pnpm-lock.yaml is always in sync with installed node_modules/
- ✅ No npm or yarn lockfiles conflict with pnpm operations

---

## Error Handling

| Error                               | Cause                         | Resolution                                     |
| ----------------------------------- | ----------------------------- | ---------------------------------------------- |
| `ENOENT: no such file or directory` | pnpm not in PATH              | Install pnpm globally; verify `pnpm --version` |
| Peer dependency warnings            | Version mismatch              | Acceptable; consult package docs if needed     |
| `npm ERR!`                          | Wrong package manager used    | Use `pnpm` not `npm` for this project          |
| Lockfile merge conflicts            | Concurrent dependency changes | Resolve conflicts, run `pnpm install`          |

---

## Developer Responsibilities

1. **Use pnpm for all package operations**: `pnpm add`, `pnpm remove`, `pnpm update` (not npm)
2. **Commit lockfile changes**: After any dependency change, commit pnpm-lock.yaml
3. **Run pnpm install after pulls**: When pnpm-lock.yaml changes, run `pnpm install`
4. **Keep pnpm version updated**: Periodically update global pnpm to latest v8.x

---

## Non-Functional Requirements

- **Performance**: `pnpm install` should complete in < 2 minutes on typical machine
- **Disk Space**: node_modules should be < 2GB (pnpm efficient storage)
- **Reliability**: lockfile must be deterministic across machines and CI/CD
- **Backward Compat**: All existing npm scripts continue to work unchanged
