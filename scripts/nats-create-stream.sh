#!/usr/bin/env bash
set -euo pipefail
NATS_URL="${NATS_URL:-nats://localhost:4222}"
STREAM="${NATS_STREAM:-LOGS}"
SUBJECTS="${NATS_SUBJECTS:-logs.>}"
if ! command -v nats >/dev/null 2>&1; then echo "nats CLI is required"; exit 1; fi
if nats --server "${NATS_URL}" stream info "${STREAM}" >/dev/null 2>&1; then
  nats --server "${NATS_URL}" stream edit "${STREAM}" --subjects "${SUBJECTS}" --storage file --retention limits --discard old --max-age 7d --defaults
else
  nats --server "${NATS_URL}" stream add "${STREAM}" --subjects "${SUBJECTS}" --storage file --retention limits --discard old --max-age 7d --defaults
fi
