import { Injectable } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { NatsJetStreamService } from "../nats/nats-jetstream.service";
import {
  JetStreamConsumerObservation,
  QueuePendingResponse,
} from "./observability.types";
import { StorageMetricsService } from "./storage-metrics.service";

@Injectable()
export class JetStreamObservabilityService {
  constructor(
    private readonly natsJetStreamService: NatsJetStreamService,
    private readonly metrics: StorageMetricsService,
  ) {}

  @Interval(15_000)
  async sample(): Promise<void> {
    if (!this.enabled()) return;
    const { streams: [queue] } = await this.getQueuePending();
    const { stream, consumer } = queue;
    if (queue.available) {
      try {
        const manager = this.natsJetStreamService.getJetStreamManager();
        const { state } = await manager.streams.info(stream);
        this.metrics.setStreamSize(stream, consumer, state);
        return;
      } catch {
        // Stream statistics and consumer health have independent permissions.
      }
    }
    this.metrics.setStreamSize(stream, consumer);
  }

  enabled(): boolean {
    return ["true", "1", "yes", "on"].includes(
      (process.env.INGESTION_ENABLED ?? "true").toLowerCase(),
    );
  }

  async getQueuePending(): Promise<QueuePendingResponse> {
    const stream = process.env.NATS_STREAM ?? "LOGS";
    const consumer = process.env.NATS_CONSUMER ?? "logarys-storage-manager";
    const observation = await this.getConsumerObservation(stream, consumer);
    this.metrics.setJetStreamQueue(stream, consumer, observation);
    return {
      available: observation.available,
      streams: [observation],
      totalPending: observation.pending,
      totalAckPending: observation.ackPending,
      totalBacklog: observation.backlog,
      checkedAt: observation.checkedAt,
    };
  }

  async getConsumerObservation(
    stream: string,
    consumer: string,
  ): Promise<JetStreamConsumerObservation> {
    try {
      const manager = this.natsJetStreamService.getJetStreamManager();
      const info = await manager.consumers.info(stream, consumer);
      const pending = info.num_pending;
      const ackPending = info.num_ack_pending;
      if (!Number.isSafeInteger(pending) || !Number.isSafeInteger(ackPending))
        throw new Error("Missing JetStream metrics");
      const backlog = pending + ackPending;
      let oldestPendingSeconds: number | null = backlog ? null : 0;
      if (backlog && process.env.OBSERVE_OLDEST_PENDING === "true") {
        // This durable reads the entire stream, in sequence, with explicit ACKs.
        // Deleted messages or a missing grant produce an unknown age, never zero.
        try {
          const message = await manager.streams.getMessage(stream, {
            seq: info.ack_floor.stream_seq + 1,
          });
          oldestPendingSeconds = Math.max(
            0,
            (Date.now() - message.time.getTime()) / 1000,
          );
        } catch {
          /* The queue counts remain valid independently of message lookup. */
        }
      }
      return {
        available: true,
        stream,
        consumer,
        pending,
        ackPending,
        backlog,
        oldestPendingSeconds,
        delivered: info.delivered.consumer_seq,
        redelivered: info.num_redelivered,
        waiting: info.num_waiting,
        checkedAt: new Date(),
      };
    } catch {
      return {
        available: false,
        stream,
        consumer,
        pending: null,
        ackPending: null,
        backlog: null,
        oldestPendingSeconds: null,
        delivered: null,
        redelivered: null,
        waiting: null,
        checkedAt: new Date(),
      };
    }
  }
}
