# Logarys Storage Manager

Storage Manager consumes NATS JetStream messages, checks event identity, writes MongoDB partitions and manages retention and indexes. Console Manager reads the same database for search and reports.

## Run locally

Use Node.js 24, npm, Bash, OpenSSL, curl and jq with an isolated MongoDB 7 and NATS JetStream 2.11 on loopback. Use a fresh database and stream. The development Compose file publishes infrastructure ports and uses test credentials. Keep it off shared networks.

```bash
npm ci
npm run build
export APP_HOST=127.0.0.1 APP_PORT=3001
export MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DATABASE=logarys
export NATS_URL=nats://127.0.0.1:4222 NATS_STREAM=LOGS
export API_TOKEN=$(openssl rand -hex 32)
export METRICS_TOKEN=$(openssl rand -hex 32)
node dist/main.js &
storage_pid=$!
```

Check the service from the same shell. The example uses port 3001 to leave port 3000 available to Ingestor. The image defaults to 3000.

```bash
base=http://127.0.0.1:3001
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 "$base/readyz"
printf 'Authorization: Bearer %s\n' "$API_TOKEN" |
  curl -fsS -H @- "$base/observability/summary" |
  jq '{status, queue, storage}'
```

Send a known event through Ingestor and verify it becomes searchable. Stop the local process with `kill "$storage_pid"`.

## Production access

- Keep the service private. Use a random `API_TOKEN` for administrative bearer authentication. Provide it to Ingestor and Console Manager as `STORAGE_MANAGER_API_TOKEN`. Assign a separate `METRICS_TOKEN` for read-only access to `GET /metrics`. Leave `PUBLIC_METRICS` disabled.
- Mount `LOGARYS_TLS_CERT_FILE` and `LOGARYS_TLS_KEY_FILE` together for HTTPS. Configure callers with the matching HTTPS service name and trusted CA.
- Configure `MONGODB_URI` and `MONGODB_DATABASE` with dedicated database credentials. Set `MONGODB_TLS_CA_FILE` for a private CA. New storage settings use majority writes. Check `GET /storage/config` after upgrades because an existing `mongodb.writeConcern.w` persists.
- Require TLS and scoped broker accounts. Set `NATS_USER` and `NATS_PASSWORD` together, with `NATS_TLS_CA_FILE` for private trust. Match `NATS_STREAM` and `NATS_SUBJECTS` with Ingestor. Share one `NATS_CONSUMER` across replicas of this workload. A fresh durable can replay all retained messages.

## Delivery and indexes

Storage Manager acknowledges confirmed writes and verified replays. An uncertain write is retried. The default partial batch flush interval is 75 ms (`INGESTION_FLUSH_INTERVAL_MS`). Monitor write latency and outstanding acknowledgements before changing batch size or workers.

The first destination for an `eventId` is recorded in `logarys_storage_event_routes` so retries can cross a UTC rotation boundary. The sparse unique `uniq_eventId` index is required even with optional indexes disabled. Only a matching stored ID and fingerprint count as a replay. Conflicting identities, other unique-index collisions and expired destinations can produce protected records in `logarys_storage_rejections`. Terminal malformed messages retain diagnostic metadata.

With retention enabled, route expiry uses the later of first routing and partition end plus retention days and one extra day. Routes created with retention disabled have no expiry. Rejections use the configured retention days. Policy changes leave existing expiry dates intact. Back up these collections with the logs and registry. Limit replay to the period covered by retained logs and routes.

Review legacy duplicate IDs first. `POST /storage/maintenance/reindex` ensures configured indexes on existing active registered partitions. With common indexes enabled, `idx_normalized_time_received_id` supports descending event-time search. Inspect results with `GET /storage/indexes/:collection`.

## Retention

By default, rotation uses daily UTC partitions by `receivedAt`. Retention runs at 02:00 Europe/Paris and removes whole partitions whose end is older than 30 days. Check `GET /storage/config` and preview candidates before changing policy.

```bash
printf 'Authorization: Bearer %s\n' "$API_TOKEN" |
  curl -fsS -H @- -H 'Content-Type: application/json' \
    -d '{"dryRun":true}' "$base/storage/maintenance/retention/run" |
  jq '{dryRun, skipped, thresholdDate, droppedCollections, failedCollections}'
```

**Omitting `dryRun: true` authorizes deletion**, even with scheduling disabled. A preview records a run and lists candidates in `droppedCollections`. Review eligible active, closed and failed partitions and verify backups. Failed deletions are retried with exponential backoff up to 60 minutes. A renewable lease coordinates retention and reindexing. Inspect `GET /storage/maintenance/runs` and `GET /storage/maintenance/locks`.

## Health and monitoring

| Route | Interpretation |
|---|---|
| `GET /livez` | Unauthenticated process liveness. Keep probes internal. |
| `GET /readyz` | Unauthenticated readiness. Requires MongoDB and an observable consumer when ingestion is enabled. Failure returns 503. |
| `GET /observability/health` | Authenticated readiness check. |
| `GET /observability/summary` | Includes queue, MongoDB, partition and maintenance status. Failed partitions degrade status. |
| `GET /storage/queue/pending` | Backlog combines pending and unacknowledged deliveries. Unavailable observations return `available: false` and null counts. |
| `GET /metrics` | Prometheus metrics. An enabled consumer is sampled every 15 seconds and collections every minute. |

Alert on failed or stale `logarys_jetstream_observation_success` and `logarys_jetstream_last_observation_timestamp_seconds` before trusting backlog. Track `logarys_storage_replayed_total`, `logarys_storage_rejected_total`, `logarys_storage_last_insert_timestamp_seconds` and `logarys_mongodb_write_latency_seconds`. For optional oldest pending age, set `OBSERVE_OLDEST_PENDING=true` with the scoped message-read grant `$JS.API.STREAM.MSG.GET.LOGS` for stream `LOGS`. Missing age with a backlog means unknown.

## Tests

Run `npm run test:functional` after building, against disposable MongoDB and JetStream instances. See [functional tests](doc/09-functional-tests.md) and [the API reference](doc/10-api-reference.md).

### Local failover and cold restore drill

After `npm ci`, run `bash test/failover-restore.sh` on Linux with MongoDB 7
(`mongod`) and `nats-server` 2.11 on PATH. The test starts three isolated
MongoDB members and a broker on random loopback ports. It stops its own
primary, publishes during election, replays five messages after a date
boundary, then compares a cold copy of a synchronized secondary with all 50
expected events, both unique indexes and the routing collection. It ignores
connection settings from the calling shell. Test the actual backup system and
multi-host recovery separately.
