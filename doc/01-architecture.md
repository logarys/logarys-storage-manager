# Architecture

`logarys-storage-manager` writes logs into MongoDB.

```txt
NATS JetStream -> logarys-storage-manager -> MongoDB
```

The application is split into NestJS modules:

```txt
mongodb       MongoDB connection
nats          NATS/JetStream connection
config        storage configuration API
storage       collection resolver, registry, writer
lock          MongoDB distributed locks
maintenance   retention cron and manual maintenance
observability JSON APIs and Prometheus metrics
ingestion     JetStream consumers and normalizer
indexes       index management API
```

## Runtime flow

```txt
1. Pull message from JetStream
2. Decode JSON
3. Normalize to StoredLog
4. Resolve MongoDB collection
5. Register collection metadata
6. Insert logs with insertMany()
7. Ack JetStream message after successful write
8. Nak message on MongoDB failure
```

## Scaling

Multiple instances can run at the same time. Coordination-sensitive operations use MongoDB atomic operations and locks.

- collection registry: `findOneAndUpdate(..., upsert: true)`
- maintenance: Mongo lock `maintenance:retention`
- index creation: idempotent `createIndex()`
- writes: `insertMany(..., { ordered: false })`
