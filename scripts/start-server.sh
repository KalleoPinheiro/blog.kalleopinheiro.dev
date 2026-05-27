#!/bin/bash

# Start Next.js dev server in background
# Output: Process ID and ready signal when server is listening

echo "Starting Next.js dev server..."

pnpm dev > /tmp/server.log 2>&1 &
SERVER_PID=$!

echo "Server PID: $SERVER_PID"

# Wait for server to be ready (use health check script)
if timeout 30 bash -c "until curl -s http://localhost:3000 > /dev/null 2>&1; do sleep 0.5; done"; then
  echo "✓ Server started (PID: $SERVER_PID)"
  echo $SERVER_PID > /tmp/server.pid
  exit 0
else
  echo "✗ Server failed to start"
  kill $SERVER_PID 2>/dev/null
  exit 1
fi
