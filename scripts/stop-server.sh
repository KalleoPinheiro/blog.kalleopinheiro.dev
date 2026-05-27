#!/bin/bash

# Stop Next.js dev server
# Reads PID from /tmp/server.pid and kills the process

if [ -f /tmp/server.pid ]; then
  SERVER_PID=$(cat /tmp/server.pid)
  echo "Stopping server (PID: $SERVER_PID)..."

  if kill $SERVER_PID 2>/dev/null; then
    echo "✓ Server stopped"
    rm -f /tmp/server.pid
    exit 0
  else
    echo "✗ Failed to stop server"
    exit 1
  fi
else
  echo "No server PID found. Server may not be running."
  exit 0
fi
