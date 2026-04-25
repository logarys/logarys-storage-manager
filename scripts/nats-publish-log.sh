#!/usr/bin/env bash
set -euo pipefail
NATS_URL="${NATS_URL:-nats://localhost:4222}"
SUBJECT="${NATS_SUBJECT:-logs.booking-api}"
EVENT_ID="evt_$(date +%s%N)"
nats --server "${NATS_URL}" pub "${SUBJECT}" "{\"eventId\":\"${EVENT_ID}\",\"tenantId\":\"locafire\",\"app\":\"booking-api\",\"service\":\"reservation\",\"source\":\"api\",\"level\":\"error\",\"message\":\"Payment failed\",\"createdAt\":\"$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")\",\"traceId\":\"trace_${EVENT_ID}\",\"requestId\":\"req_${EVENT_ID}\",\"payload\":{\"statusCode\":402,\"route\":\"/api/payment\",\"payment\":{\"provider\":\"stripe\",\"amount\":12000,\"currency\":\"EUR\"}}}"
echo "Published ${EVENT_ID}"
