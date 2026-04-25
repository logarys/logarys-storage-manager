# MongoDB storage

Logs are stored in rotated collections.

Examples:

```txt
logs_2026_04_24
logs_2026_04
logs_2026_W17
```

Collections are created implicitly on first insert.

## StoredLog

```ts
interface StoredLog {
  eventId?: string;
  tenantId?: string;
  app?: string;
  service?: string;
  source?: string;
  level?: string;
  message?: string;
  createdAt: Date;
  receivedAt: Date;
  traceId?: string;
  requestId?: string;
  userId?: string;
  payload: Record<string, unknown>;
}
```

## Registry

Collection metadata is stored in `logarys_storage_collections`.

## Payload queries

Payload fields are queryable with MongoDB dot notation:

```js
db.logs_2026_04_24.find({ "payload.statusCode": 500 });
```
