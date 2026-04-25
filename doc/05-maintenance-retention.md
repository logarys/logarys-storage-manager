# Maintenance and retention

Maintenance uses `@nestjs/schedule`.

The retention scheduler runs every minute and checks the configured run time.

Retention purge drops expired collections instead of deleting documents.

Manual API:

```txt
POST /storage/maintenance/retention/run
GET  /storage/maintenance/runs
GET  /storage/maintenance/retention/last-run
GET  /storage/maintenance/locks
```

Dry run:

```json
{ "dryRun": true }
```

Real purge:

```json
{ "dryRun": false }
```

A MongoDB lock named `maintenance:retention` prevents concurrent purge execution.
