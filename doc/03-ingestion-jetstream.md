# JetStream ingestion

The service uses a durable pull consumer.

Environment:

```bash
NATS_STREAM=LOGS
NATS_CONSUMER=logarys-storage-manager
INGESTION_WORKERS=2
INGESTION_BATCH_SIZE=500
INGESTION_FLUSH_INTERVAL_MS=1000
```

## Expected message format

```json
{
  "eventId": "evt_001",
  "tenantId": "locafire",
  "app": "booking-api",
  "service": "reservation",
  "level": "error",
  "message": "Payment failed",
  "createdAt": "2026-04-24T16:50:00.000Z",
  "payload": { "statusCode": 402, "route": "/api/payment" }
}
```

JetStream metadata is not stored in MongoDB. Use `eventId` for idempotency.

Malformed message strategy:

```bash
INGESTION_MALFORMED_MESSAGE_STRATEGY=term
```
