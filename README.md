# Logarys Storage Manager

`logarys-storage-manager` consumes logs from NATS JetStream and stores them into MongoDB using time-based collection rotation.

It does **not** expose the user-facing log search API. The query application reads MongoDB directly and can call this service to manage indexes.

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


## Responsibilities

- Consume NATS JetStream messages
- Normalize logs
- Store logs into MongoDB
- Rotate MongoDB collections by period
- Purge expired collections
- Manage MongoDB indexes on demand
- Expose observability APIs
- Expose `/metrics` for Prometheus/Grafana

## Quick start

```bash
cp .env.example .env
docker compose up -d --build
./scripts/nats-create-stream.sh
./scripts/nats-publish-log.sh
curl http://localhost:3000/observability/summary \
  -H "Authorization: Bearer change-me" | jq
```

## URLs

```txt
Storage Manager:  http://localhost:3000
NATS monitoring:  http://localhost:8222
Prometheus:       http://localhost:9090
Grafana:          http://localhost:3001
```

Grafana default credentials:

```txt
admin / admin
```

## Documentation

- [Architecture](doc/01-architecture.md)
- [Configuration](doc/02-configuration.md)
- [JetStream ingestion](doc/03-ingestion-jetstream.md)
- [MongoDB storage](doc/04-storage-mongodb.md)
- [Maintenance and retention](doc/05-maintenance-retention.md)
- [Index management](doc/06-index-management.md)
- [Observability](doc/07-observability.md)
- [Docker development environment](doc/08-docker-dev.md)
- [Functional tests](doc/09-functional-tests.md)
- [API reference](doc/10-api-reference.md)

## Main API endpoints

```txt
GET  /storage/config
PUT  /storage/config
POST /storage/config/reset

GET /storage/collections
GET /storage/collections?status=active
GET /storage/collections/:name

GET /storage/queue/pending

POST /storage/maintenance/retention/run
GET  /storage/maintenance/runs
GET  /storage/maintenance/retention/last-run
GET  /storage/maintenance/locks

GET    /storage/indexes/:collection
POST   /storage/indexes
POST   /storage/indexes/inspect
POST   /storage/indexes/cardinality
DELETE /storage/indexes

GET /observability/health
GET /observability/summary
GET /observability/jetstream
GET /observability/mongodb
GET /observability/storage
GET /observability/maintenance
GET /metrics
```

## Functional tests

```bash
docker compose up -d nats mongodb
npm run test:functional
```
