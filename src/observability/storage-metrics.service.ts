import { Injectable } from "@nestjs/common";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Counter, Gauge, Histogram } from "prom-client";

@Injectable()
export class StorageMetricsService {
  constructor(
    @InjectMetric("logarys_storage_replayed_total")
    private readonly replayed: Counter<string>,
    @InjectMetric("logarys_storage_rejected_total")
    private readonly rejected: Counter<string>,
    @InjectMetric("logarys_storage_last_insert_timestamp_seconds")
    private readonly lastInsert: Gauge<string>,
    @InjectMetric("logarys_jetstream_observation_success")
    private readonly observation: Gauge<string>,
    @InjectMetric("logarys_jetstream_last_observation_timestamp_seconds")
    private readonly lastObservation: Gauge<string>,
    @InjectMetric("logarys_jetstream_stream_bytes")
    private readonly streamBytes: Gauge<string>,
    @InjectMetric("logarys_jetstream_retained_messages")
    private readonly retainedMessages: Gauge<string>,
    @InjectMetric("logarys_jetstream_last_sequence")
    private readonly lastSequence: Gauge<string>,
    @InjectMetric("logarys_jetstream_oldest_pending_seconds")
    private readonly oldestPending: Gauge<string>,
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
  incrementReplayed() {
    this.replayed.inc();
  }
  incrementRejected(reason: string) {
    this.rejected.inc({ reason });
  }
  incrementIngestedMessages(pipeline: string, count = 1): void {
    this.ingestionMessagesTotal.inc({ pipeline }, count);
  }
  incrementFailedMessages(pipeline: string, count = 1): void {
    this.ingestionFailedMessagesTotal.inc({ pipeline }, count);
  }
  incrementInsertedDocuments(collection: string, count: number): void {
    this.mongoInsertedDocumentsTotal.inc({ collection }, count);
    if (count) this.lastInsert.set(Date.now() / 1000);
  }
  incrementMongoInsertErrors(collection: string, count = 1): void {
    this.mongoInsertErrorsTotal.inc({ collection }, count);
  }
  observeMongoWriteLatency(collection: string, seconds: number): void {
    this.mongoWriteLatencySeconds.observe({ collection }, seconds);
  }
  setStreamSize(
    stream: string,
    consumer: string,
    state?: { bytes: number; messages: number; last_seq: number },
  ) {
    const labels = { stream, consumer };
    if (!state) {
      this.streamBytes.remove(labels);
      this.retainedMessages.remove(labels);
      this.lastSequence.remove(labels);
      return;
    }
    this.streamBytes.set(labels, state.bytes);
    this.retainedMessages.set(labels, state.messages);
    this.lastSequence.set(labels, state.last_seq);
  }
  setJetStreamQueue(
    stream: string,
    consumer: string,
    values: {
      pending: number | null;
      ackPending: number | null;
      backlog: number | null;
      oldestPendingSeconds: number | null;
    },
  ): void {
    const labels = { stream, consumer };
    const { pending, ackPending, backlog, oldestPendingSeconds } = values;
    if (oldestPendingSeconds === null) this.oldestPending.remove(labels);
    else this.oldestPending.set(labels, oldestPendingSeconds);
    if (pending === null || ackPending === null || backlog === null) {
      this.observation.set(labels, 0);
      this.jetstreamPendingMessages.remove(labels);
      this.jetstreamAckPendingMessages.remove(labels);
      this.jetstreamBacklogMessages.remove(labels);
      return;
    }
    this.observation.set(labels, 1);
    this.lastObservation.set(labels, Date.now() / 1000);
    this.jetstreamPendingMessages.set(labels, pending);
    this.jetstreamAckPendingMessages.set(labels, ackPending);
    this.jetstreamBacklogMessages.set(labels, backlog);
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
