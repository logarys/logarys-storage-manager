import {
  makeCounterProvider,
  makeGaugeProvider,
  makeHistogramProvider,
} from "@willsoto/nestjs-prometheus";

export const metricsProviders = [
  makeCounterProvider({
    name: "logarys_ingestion_messages_total",
    help: "Total ingested JetStream messages",
    labelNames: ["pipeline"],
  }),
  makeCounterProvider({
    name: "logarys_ingestion_failed_messages_total",
    help: "Total failed JetStream messages",
    labelNames: ["pipeline"],
  }),
  makeCounterProvider({
    name: "logarys_mongodb_inserted_documents_total",
    help: "Total MongoDB inserted documents",
    labelNames: ["collection"],
  }),
  makeCounterProvider({
    name: "logarys_mongodb_insert_errors_total",
    help: "Total MongoDB insert errors",
    labelNames: ["collection"],
  }),
  makeHistogramProvider({
    name: "logarys_mongodb_write_latency_seconds",
    help: "MongoDB write latency in seconds",
    labelNames: ["collection"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  }),
  makeGaugeProvider({
    name: "logarys_jetstream_pending_messages",
    help: "JetStream pending messages",
    labelNames: ["stream", "consumer"],
  }),
  makeGaugeProvider({
    name: "logarys_jetstream_ack_pending_messages",
    help: "JetStream ack pending messages",
    labelNames: ["stream", "consumer"],
  }),
  makeGaugeProvider({
    name: "logarys_jetstream_backlog_messages",
    help: "JetStream backlog messages",
    labelNames: ["stream", "consumer"],
  }),
  makeGaugeProvider({
    name: "logarys_storage_collections_total",
    help: "Registered storage collections",
    labelNames: ["status"],
  }),
  makeCounterProvider({
    name: "logarys_maintenance_retention_runs_total",
    help: "Total retention maintenance runs",
    labelNames: ["status"],
  }),
  makeCounterProvider({
    name: "logarys_maintenance_retention_errors_total",
    help: "Total retention maintenance errors",
  }),
  makeHistogramProvider({
    name: "logarys_maintenance_retention_duration_seconds",
    help: "Retention maintenance duration in seconds",
    buckets: [0.1, 0.5, 1, 2, 5, 10, 30, 60, 120, 300],
  }),
];
