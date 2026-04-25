# Docker development environment

Start:

```bash
cp .env.example .env
docker compose up -d --build
```

Create NATS stream:

```bash
./scripts/nats-create-stream.sh
```

Publish logs:

```bash
./scripts/nats-publish-log.sh
COUNT=10000 ./scripts/nats-publish-many.sh
```

URLs:

```txt
API:        http://localhost:3000
NATS:       http://localhost:8222
Prometheus: http://localhost:9090
Grafana:    http://localhost:3001
```
