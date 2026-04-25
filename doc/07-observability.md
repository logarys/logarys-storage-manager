# Observability

JSON API:

```txt
GET /observability/health
GET /observability/summary
GET /observability/jetstream
GET /observability/mongodb
GET /observability/storage
GET /observability/maintenance
GET /storage/queue/pending
```

Prometheus endpoint:

```txt
GET /metrics
```

Main metrics:

```txt
logarys_jetstream_pending_messages
logarys_jetstream_ack_pending_messages
logarys_jetstream_backlog_messages
logarys_ingestion_messages_total
logarys_ingestion_failed_messages_total
logarys_mongodb_inserted_documents_total
logarys_mongodb_insert_errors_total
logarys_mongodb_write_latency_seconds
logarys_storage_collections_total
logarys_maintenance_retention_runs_total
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

