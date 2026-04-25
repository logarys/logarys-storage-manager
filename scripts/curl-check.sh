#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
API_TOKEN="${API_TOKEN:-change-me}"
AUTH_HEADER="Authorization: Bearer ${API_TOKEN}"

echo "Health"
curl -s "${BASE_URL}/observability/health" -H "${AUTH_HEADER}" | jq

echo "Storage config"
curl -s "${BASE_URL}/storage/config" -H "${AUTH_HEADER}" | jq

echo "Storage collections"
curl -s "${BASE_URL}/storage/collections" -H "${AUTH_HEADER}" | jq

echo "Queue pending"
curl -s "${BASE_URL}/storage/queue/pending" -H "${AUTH_HEADER}" | jq

echo "Observability summary"
curl -s "${BASE_URL}/observability/summary" -H "${AUTH_HEADER}" | jq

echo "Metrics sample"
curl -s "${BASE_URL}/metrics" -H "${AUTH_HEADER}" | head -n 30
