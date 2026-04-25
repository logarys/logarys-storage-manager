# Functional tests

Start dependencies:

```bash
docker compose up -d nats mongodb
```

Run:

```bash
npm run test:functional
```

Tests cover configuration, ingestion, index management, maintenance and observability.
