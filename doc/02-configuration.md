# Configuration

Configuration is stored in MongoDB collection `logarys_storage_config`.

Default document:

```json
{
  "_id": "default",
  "mongodb": {
    "database": "logarys",
    "collectionPrefix": "logs",
    "writeConcern": { "w": 1 }
  },
  "rotation": { "period": "daily", "dateField": "receivedAt" },
  "retention": {
    "enabled": true,
    "retentionDays": 30,
    "runAt": ["02:00"],
    "timezone": "Europe/Paris"
  },
  "indexes": { "common": true, "payload": [], "ensureMode": "async" },
  "maintenance": { "enabled": true, "leaderLockTtlMs": 60000 }
}
```

## API authentication

All API routes are protected by a Bearer token.

```http
Authorization: Bearer <API_TOKEN>
```

Configure the token with:

```bash
API_TOKEN=change-me
```

The `/metrics` endpoint is protected by default. Set `PUBLIC_METRICS=true` only if Prometheus cannot send the Bearer token.


## API

```txt
GET  /storage/config
PUT  /storage/config
POST /storage/config/reset
```

## Rotation

Supported periods:

```txt
hourly
daily
weekly
monthly
```

Recommended date field: `receivedAt`.

## Retention

`runAt` uses `HH:mm` format in the configured timezone.

```json
{ "retention": { "retentionDays": 15, "runAt": ["02:00", "14:00"] } }
```
