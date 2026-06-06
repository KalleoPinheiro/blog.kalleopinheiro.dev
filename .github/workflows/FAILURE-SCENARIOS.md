# Server Startup Failure Scenarios

## Edge Cases & Expected Behavior

### Scenario 1: Port Conflict (localhost:3000 in use)

**Cause**: Process already listening on port 3000 (lingering from prior run, other service)

**Detection**: Health check timeout

- `wait-for-server.sh` waits 30s, polls every 500ms
- `curl http://localhost:3000` fails (connection refused)

**Expected Outcome**:

- Health check exits with code 1 after 30s
- Workflow fails with clear error: "Server startup timeout after 30s"
- GitHub Actions logs show curl failure attempts
- Recommendation: Check `lsof -ti:3000` and kill blocking process

**Test Approach**:

```bash
# Simulate port conflict
nc -l 3000 &
./scripts/start-server.sh
# Should fail with timeout after 30s
```

---

### Scenario 2: Build Error During Server Startup

**Cause**: Build-time errors in Next.js (missing dependencies, syntax errors, config issues)

**Detection**: `pnpm dev` exits with error code

**Expected Outcome**:

- Server process dies before health check completes
- Health check waits full 30s, then fails
- Logs show build error from Next.js
- Workflow fails with: "Server failed to start"

**Test Approach**:

```bash
# Simulate build error (temporarily break a source file)
echo "syntax error" >> src/app/page.tsx
./scripts/start-server.sh
# Should fail within 30s with Next.js error
```

---

### Scenario 3: Cypress Process Interruption

**Cause**: Test runner process killed unexpectedly (OOM, signal, segfault)

**Detection**: Non-zero exit code from Cypress

**Expected Outcome**:

- Cypress run exits with error code
- Server cleanup step still executes (via `finally` or trap)
- Logs show Cypress failure details
- Workflow fails, but server is cleaned up

**Test Approach**:

```bash
# Start server, run test, kill Cypress mid-test
./scripts/start-server.sh &
SERVER_PID=$!
pnpm test:e2e & TEST_PID=$!
sleep 5
kill -9 $TEST_PID
# Server cleanup should still execute
```

---

### Scenario 4: Flaky E2E Tests (Network Timeouts, Timing Issues)

**Cause**: Test waits for DOM elements that take longer than expected; network delays

**Behavior**: Cypress default retry strategy applies

- Single test failure does NOT fail whole run (unless --bail flag set)
- Flaky tests should use Cypress built-in waits (cy.get, cy.intercept)
- Manual hard waits (cy.wait(1000)) should be avoided

**Cypress Configuration**:

- Retry strategy: `cypress run --retries 2` (can retry up to 2 times in CI)
- Built-in waits: 4s default, configurable per command
- Screenshot/video: Captured on failure for debugging

**Expected Outcome**:

- Individual test fails, full run continues
- Videos/screenshots uploaded to GitHub Actions artifacts
- Other tests complete normally
- Workflow succeeds if final pass count meets threshold

**Mitigation**:

- Use `cy.intercept()` to stub slow API calls
- Use `cy.get()` with default 4s timeout (not `cy.wait()`)
- Avoid hard-coded delays

---

## Cleanup Guarantee

All failure scenarios must guarantee server cleanup:

```bash
# start-server.sh
pnpm dev > /tmp/server.log 2>&1 &
SERVER_PID=$!
echo $SERVER_PID > /tmp/server.pid
# ...health check and retry logic...

# stop-server.sh (always runs)
if [ -f /tmp/server.pid ]; then
  kill $(cat /tmp/server.pid)
fi
```

In GitHub Actions workflows, cleanup via `finally:` step or `always:` step ensures server is stopped regardless of test result.

---

## Testing This Document

Before merging workflows:

1. [ ] Test port conflict scenario (nc -l 3000, run start-server.sh)
2. [ ] Test build error scenario (corrupt source, run start-server.sh)
3. [ ] Test E2E with flaky test (use cy.wait(1000) in test, see if retry helps)
4. [ ] Verify server cleanup (check ps aux | grep node after stop)
5. [ ] Test GitHub Actions execution (push to branch, verify logs)
