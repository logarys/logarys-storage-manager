#!/usr/bin/env bash
set -euo pipefail
NATS_URL="${NATS_URL:-nats://localhost:4222}"
SUBJECT="${NATS_SUBJECT:-logs.booking-api}"
COUNT="${COUNT:-1000}"
for i in $(seq 1 "${COUNT}"); do
  EVENT_ID="evt_$(date +%s%N)_${i}"
  case $((RANDOM % 5)) in 0) HTTP_STATUS=200 ;; 1) HTTP_STATUS=201 ;; 2) HTTP_STATUS=400 ;; 3) HTTP_STATUS=404 ;; *) HTTP_STATUS=500 ;; esac
  nats --server "${NATS_URL}" pub "${SUBJECT}" "{\"eventId\":\"${EVENT_ID}\",\"tenantId\":\"locafire\",\"app\":\"booking-api\",\"service\":\"reservation\",\"source\":\"api\",\"level\":\"info\",\"message\":\"Request completed\",\"createdAt\":\"$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")\",\"traceId\":\"trace_${EVENT_ID}\",\"requestId\":\"req_${EVENT_ID}\",\"payload\":{\"statusCode\":${HTTP_STATUS},\"route\":\"/api/products\",\"durationMs\":$((RANDOM % 500)),\"customer\":{\"id\":$((RANDOM % 1000))}}}" >/dev/null
 done
echo "Published ${COUNT} messages"
