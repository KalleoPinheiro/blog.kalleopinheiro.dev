#!/bin/bash

# Wait for server to be ready at localhost:3000
# Args: None
# Timeout: 30 seconds
# Polling interval: 500ms

TIMEOUT=30
INTERVAL=0.5
ELAPSED=0

echo "Waiting for server at http://localhost:3000..."

while [ $ELAPSED -lt $TIMEOUT ]; do
  if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo "✓ Server ready (${ELAPSED}s)"
    exit 0
  fi

  sleep $INTERVAL
  ELAPSED=$(echo "$ELAPSED + $INTERVAL" | bc)
done

echo "✗ Server startup timeout after ${TIMEOUT}s"
exit 1
