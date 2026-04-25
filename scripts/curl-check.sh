#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${BASE_URL:-http://localhost:3000}"
curl -s "${BASE_URL}/observability/health" | jq
curl -s "${BASE_URL}/storage/config" | jq
curl -s "${BASE_URL}/storage/collections" | jq
curl -s "${BASE_URL}/storage/queue/pending" | jq
curl -s "${BASE_URL}/observability/summary" | jq
curl -s "${BASE_URL}/metrics" | head -n 30
