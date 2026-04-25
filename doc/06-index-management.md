# Index management

The query application can call this service to manage MongoDB indexes.

```txt
GET    /storage/indexes/:collection
POST   /storage/indexes
POST   /storage/indexes/inspect
POST   /storage/indexes/cardinality
DELETE /storage/indexes
```

## Create an index

```json
{
  "collection": "logs_2026_04_24",
  "fields": [
    { "field": "payload.statusCode", "direction": 1 },
    { "field": "createdAt", "direction": -1 }
  ],
  "name": "idx_payload_statusCode_createdAt"
}
```

## Cardinality

Exact:

```json
{
  "collection": "logs_2026_04_24",
  "field": "payload.statusCode",
  "exact": true
}
```

Sampled:

```json
{
  "collection": "logs_2026_04_24",
  "field": "payload.route",
  "exact": false,
  "sampleSize": 10000
}
```
