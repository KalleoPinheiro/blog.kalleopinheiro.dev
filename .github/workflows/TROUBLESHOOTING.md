# CI/CD Test Troubleshooting Guide

## Common Issues & Solutions

### Unit Tests Fail

**Problem**: `pnpm test:coverage` fails with error message

**Diagnosis**:

1. Check test output for specific failures
2. Look for coverage threshold errors (< 80%)
3. Verify dependencies are installed: `pnpm ls`

**Solution**:

- Fix failing tests: Review test output, update code/tests
- Improve coverage: Write tests for uncovered lines
- Clear cache: `rm -rf .vitest`

---

### E2E Tests Timeout

**Problem**: "Server startup timeout after 30s"

**Likely Cause**:

- Port 3000 already in use
- Next.js build failed
- Network/DNS issue

**Solution**:

```bash
# Check what's using port 3000
lsof -ti:3000 | xargs kill

# Test server startup manually
pnpm build && pnpm dev

# If build fails, check Next.js errors
# If server starts, issue was port conflict
```

---

### E2E Tests Fail Mid-Run

**Problem**: Some Cypress tests fail, others pass

**Likely Cause**:

- Flaky tests (timing issues, network delays)
- DOM element not ready when expected
- Hard-coded wait times

**Solution**:

```bash
# Retry with tolerance (configured in workflow)
pnpm test:e2e --retries 2

# Or run specific test for debugging
pnpm test:e2e:open  # Interactive mode for debugging
```

**Prevention**:

- Use Cypress built-in waits: `cy.get()`, `cy.contains()` (default 4s timeout)
- Avoid hard-coded waits: `cy.wait(1000)` ❌
- Use intercepts for slow APIs: `cy.intercept()`

---

### Local `pnpm test:ci` Fails But GitHub Actions Passes

**Problem**: Tests work in CI but fail locally

**Likely Cause**:

- Different Node versions
- Stale dependencies
- Environment variables not set

**Solution**:

```bash
# Verify Node version matches CI (18.x)
node --version

# Clean and reinstall
rm -rf node_modules pnpm-lock.yaml
pnpm install

# Check environment
echo $CI    # Should be empty locally
echo $NODE_ENV  # Should be empty or 'development'

# Run with CI variables if needed
CI=true NODE_ENV=test pnpm test:ci
```

---

### GitHub Actions Artifact Not Captured

**Problem**: E2E failed but videos/screenshots not in artifacts

**Likely Cause**:

- Tests didn't fail (artifacts only on failure)
- Cypress didn't generate videos (disabled in config)
- GitHub Actions cleanup deleted artifacts

**Solution**:

- Check workflow logs for test results (passed/failed)
- Verify cypress.config.ts has `video: true` and `screenshotOnRunFailure: true`
- Artifacts retained for 7 days (GitHub default 30 days)

---

### Port Conflict (localhost:3000 in use)

**Problem**: Server startup fails, another process uses port 3000

**Diagnosis**:

```bash
lsof -ti:3000  # Shows process ID
```

**Solution**:

```bash
# Kill the process
lsof -ti:3000 | xargs kill -9

# Or find what's using it
ps aux | grep node
ps aux | grep "3000"
```

---

### Coverage Threshold Not Met

**Problem**: `FAIL [ Coverage threshold not met ]`

**Coverage Target**: ≥80%

**Solution**:

1. Check coverage report:

   ```bash
   pnpm test:coverage
   open coverage/index.html  # View detailed report
   ```

2. Identify uncovered lines in report

3. Write tests for uncovered code:

   ```typescript
   // Example: Test error case
   it('handles error gracefully', () => {
     expect(() => riskyFunction()).not.toThrow()
   })
   ```

4. Verify coverage passes:

   ```bash
   pnpm test:coverage  # Should show ≥80%
   ```

---

### Build Fails (Next.js)

**Problem**: `pnpm build` fails with error

**Common Causes**:

- TypeScript errors
- Missing dependencies
- Configuration issues

**Solution**:

```bash
# Clear build cache
rm -rf .next out

# Rebuild with verbose output
pnpm build

# Check for TypeScript errors
pnpm tsc --noEmit

# Check for lint errors
pnpm lint
```

---

### GitHub Actions Workflow Doesn't Run

**Problem**: Workflow not triggering on push/PR

**Likely Cause**:

- Workflow disabled in GitHub settings
- Branch protection rules
- YAML syntax error

**Solution**:

1. Check GitHub repo settings > Actions > General
   - Ensure "Allow all actions and reusable workflows" is selected

2. Verify workflow syntax:

   ```bash
   # Validate YAML (requires yq)
   yq eval '.jobs' .github/workflows/test-unit.yml
   ```

3. Check branch protection rules (if PR doesn't run)
   - Settings > Branch protection rules
   - Ensure required checks are configured

---

## Success Indicators

✓ **Unit Tests Phase**:

- 3 tests pass (100% coverage)
- "Statements: 100%" in coverage report
- ~2 minutes execution time

✓ **E2E Tests Phase**:

- 3 E2E tests pass
- Video captured (cypress/videos/)
- "All specs passed!" message
- ~1 second per test

✓ **Local test:ci**:

- Unit tests pass + coverage ≥80%
- E2E tests pass
- Server starts and stops cleanly
- Exit code: 0
- Total time: <10 minutes

---

## Getting Help

1. Check GitHub Actions logs for exact error
2. Review test failure output (stack trace)
3. Check this guide for similar issues
4. View failure scenarios: `.github/workflows/FAILURE-SCENARIOS.md`
5. Review environment setup: `.github/workflows/ENVIRONMENT.md`
