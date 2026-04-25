import { Injectable, Logger } from "@nestjs/common";
import { NatsJetStreamService } from "../nats/nats-jetstream.service";
import {
  JetStreamConsumerObservation,
  QueuePendingResponse,
} from "./observability.types";

@Injectable()
export class JetStreamObservabilityService {
  private readonly logger = new Logger(JetStreamObservabilityService.name);

  constructor(private readonly natsJetStreamService: NatsJetStreamService) {}

  async getQueuePending(): Promise<QueuePendingResponse> {
    const stream = process.env.NATS_STREAM ?? "LOGS";
    const consumer = process.env.NATS_CONSUMER ?? "logarys-storage-manager";

    const observation = await this.getConsumerObservation(stream, consumer);

    return {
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
    const manager = this.natsJetStreamService.getJetStreamManager();

    try {
      const info = await manager.consumers.info(stream, consumer);

      const pending = info.num_pending ?? 0;
      const ackPending = info.num_ack_pending ?? 0;
      const backlog = pending + ackPending;

      return {
        stream,
        consumer,

        pending,
        ackPending,
        backlog,

        delivered: Number(info.delivered?.consumer_seq ?? 0),
        redelivered: info.num_redelivered ?? 0,
        waiting: info.num_waiting ?? 0,

        checkedAt: new Date(),
      };
    } catch (error) {
      this.logger.warn(
        `Unable to read JetStream consumer "${consumer}" on stream "${stream}". Returning empty queue state.`,
      );

      return {
        stream,
        consumer,

        pending: 0,
        ackPending: 0,
        backlog: 0,

        delivered: 0,
        redelivered: 0,
        waiting: 0,

        checkedAt: new Date(),
      };
    }
  }
}
