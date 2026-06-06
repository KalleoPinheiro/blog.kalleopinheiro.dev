# GitHub Actions Workflow Environment Setup

## Configuration Guide

### Node.js & pnpm

- **Node.js**: v18+ (set via setup-node action)
- **pnpm**: v8+ (set via pnpm/action-setup)
- **pnpm caching**: Enabled via pnpm/action-setup with auto cache management

### Environment Variables

- **CI=true**: Set automatically by GitHub Actions (standard)
- **NODE_ENV**: `test` (optional, for E2E workflow)
- **CYPRESS_HEADLESS**: `true` (E2E workflow only, suppresses interactive mode)

### Caching Strategy

pnpm caching is configured in workflows:

```yaml
- uses: pnpm/action-setup@v2
  with:
    version: 8
```

This auto-enables pnpm store caching for faster installs across workflow runs.

### Server Management

- Dev server runs on `localhost:3000` (hardcoded in Next.js)
- Health check timeout: 30 seconds max (`.github/scripts/wait-for-server.sh`)
- Server cleanup: Automatic on workflow completion via cleanup step

### Artifact Retention

- **Default**: 30 days (GitHub Actions default)
- **E2E videos/screenshots**: Captured on test failure in `cypress-artifacts/` directory
- **Manual override**: Configure `retention-days` in workflow if needed

### CI vs Local Testing

- **GitHub Actions**: Headless mode, no UI, artifacts captured
- **Local**: Interactive mode available via `cypress open`
- **Parity**: Both use same test commands (`pnpm test:coverage`, `pnpm test:e2e`)

## Troubleshooting

### Port Conflict

If `localhost:3000` is in use:

- Workflows fail with clear timeout error from health check
- Logs show "Server startup timeout after 30s"
- Local: Kill process on port 3000 (`lsof -ti:3000 | xargs kill`)

### Timeout Errors

- Standard workflow timeout: GitHub Actions default 6 hours
- Server health check timeout: 30 seconds (hardcoded)
- Cypress timeout: Configured in cypress.config.ts

### Coverage Threshold

- Unit test workflow enforces ≥80% coverage (fails if below threshold)
- Configured in vitest: `--coverage` flag with v8 provider
