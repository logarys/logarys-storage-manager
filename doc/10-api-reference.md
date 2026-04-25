# API reference

## Configuration

```txt
GET  /storage/config
PUT  /storage/config
POST /storage/config/reset
```

## Collections

```txt
GET /storage/collections
GET /storage/collections?status=active
GET /storage/collections/:name
```

## Queue

```txt
GET /storage/queue/pending
```

## Maintenance

```txt
POST /storage/maintenance/retention/run
GET  /storage/maintenance/runs
GET  /storage/maintenance/retention/last-run
GET  /storage/maintenance/locks
```

## Indexes

```txt
GET    /storage/indexes/:collection
POST   /storage/indexes
POST   /storage/indexes/inspect
POST   /storage/indexes/cardinality
DELETE /storage/indexes
```

## Observability

```txt
GET /observability/health
GET /observability/summary
GET /observability/jetstream
GET /observability/mongodb
GET /observability/storage
GET /observability/maintenance
GET /metrics
```
