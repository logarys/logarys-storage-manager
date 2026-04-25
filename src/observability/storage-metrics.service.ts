import { Injectable } from "@nestjs/common";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Counter, Gauge, Histogram } from "prom-client";

@Injectable()
export class StorageMetricsService {
  constructor(
    @InjectMetric("logarys_ingestion_messages_total")
    private readonly ingestionMessagesTotal: Counter<string>,
    @InjectMetric("logarys_ingestion_failed_messages_total")
    private readonly ingestionFailedMessagesTotal: Counter<string>,
    @InjectMetric("logarys_mongodb_inserted_documents_total")
    private readonly mongoInsertedDocumentsTotal: Counter<string>,
    @InjectMetric("logarys_mongodb_insert_errors_total")
    private readonly mongoInsertErrorsTotal: Counter<string>,
    @InjectMetric("logarys_mongodb_write_latency_seconds")
    private readonly mongoWriteLatencySeconds: Histogram<string>,
    @InjectMetric("logarys_jetstream_pending_messages")
    private readonly jetstreamPendingMessages: Gauge<string>,
    @InjectMetric("logarys_jetstream_ack_pending_messages")
    private readonly jetstreamAckPendingMessages: Gauge<string>,
    @InjectMetric("logarys_jetstream_backlog_messages")
    private readonly jetstreamBacklogMessages: Gauge<string>,
    @InjectMetric("logarys_storage_collections_total")
    private readonly storageCollectionsTotal: Gauge<string>,
    @InjectMetric("logarys_maintenance_retention_runs_total")
    private readonly maintenanceRetentionRunsTotal: Counter<string>,
    @InjectMetric("logarys_maintenance_retention_errors_total")
    private readonly maintenanceRetentionErrorsTotal: Counter<string>,
    @InjectMetric("logarys_maintenance_retention_duration_seconds")
    private readonly maintenanceRetentionDurationSeconds: Histogram<string>,
  ) {}
  incrementIngestedMessages(pipeline: string, count = 1): void {
    this.ingestionMessagesTotal.inc({ pipeline }, count);
  }
  incrementFailedMessages(pipeline: string, count = 1): void {
    this.ingestionFailedMessagesTotal.inc({ pipeline }, count);
  }
  incrementInsertedDocuments(collection: string, count: number): void {
    this.mongoInsertedDocumentsTotal.inc({ collection }, count);
  }
  incrementMongoInsertErrors(collection: string, count = 1): void {
    this.mongoInsertErrorsTotal.inc({ collection }, count);
  }
  observeMongoWriteLatency(collection: string, seconds: number): void {
    this.mongoWriteLatencySeconds.observe({ collection }, seconds);
  }
  setJetStreamQueue(
    stream: string,
    consumer: string,
    values: { pending: number; ackPending: number; backlog: number },
  ): void {
    const labels = { stream, consumer };
    this.jetstreamPendingMessages.set(labels, values.pending);
    this.jetstreamAckPendingMessages.set(labels, values.ackPending);
    this.jetstreamBacklogMessages.set(labels, values.backlog);
  }
  setStorageCollectionsTotal(status: string, count: number): void {
    this.storageCollectionsTotal.set({ status }, count);
  }
  incrementRetentionRun(status: "success" | "error"): void {
    this.maintenanceRetentionRunsTotal.inc({ status });
    if (status === "error") this.maintenanceRetentionErrorsTotal.inc();
  }
  observeRetentionDuration(seconds: number): void {
    this.maintenanceRetentionDurationSeconds.observe(seconds);
  }
}
