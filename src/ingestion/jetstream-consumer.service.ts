import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from "@nestjs/common";
import {
  AckPolicy,
  Consumer,
  DeliverPolicy,
  DiscardPolicy,
  JsMsg,
  RetentionPolicy,
  StorageType,
} from "nats";
import { NatsJetStreamService } from "../nats/nats-jetstream.service";
import { StorageMetricsService } from "../observability/storage-metrics.service";
import { MongoLogWriterService } from "../storage/mongo-log-writer.service";
import { StoredLog } from "../storage/storage.types";
import { MalformedLogMessageError } from "./ingestion.errors";
import { IngestionConfigService } from "./ingestion-config.service";
import { IngestionConfig } from "./ingestion.types";
import { LogNormalizerService } from "./log-normalizer.service";

@Injectable()
export class JetStreamConsumerService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(JetStreamConsumerService.name);

  private running = false;
  private workers: Promise<void>[] = [];

  constructor(
    private readonly natsJetStreamService: NatsJetStreamService,
    private readonly ingestionConfigService: IngestionConfigService,
    private readonly logNormalizerService: LogNormalizerService,
    private readonly mongoLogWriterService: MongoLogWriterService,
    private readonly storageMetricsService: StorageMetricsService,
  ) {}

  async onModuleInit(): Promise<void> {
    const config = this.ingestionConfigService.getConfig();

    if (!config.enabled) {
      this.logger.warn("JetStream ingestion is disabled");
      return;
    }

    await this.ensureDurableConsumer(config);

    this.running = true;

    for (let workerIndex = 0; workerIndex < config.workers; workerIndex++) {
      this.workers.push(this.startWorker(workerIndex, config));
    }

    this.logger.log(
      `Started ${config.workers} JetStream ingestion worker(s) on ${config.stream}/${config.consumer}`,
    );
  }

  async onApplicationShutdown(): Promise<void> {
    this.running = false;

    await Promise.allSettled(this.workers);

    this.workers = [];
  }

  private async ensureDurableConsumer(config: IngestionConfig): Promise<void> {
    const manager = this.natsJetStreamService.getJetStreamManager();

    await this.ensureStreamExists(config);

    try {
      await manager.consumers.info(config.stream, config.consumer);
      return;
    } catch {
      this.logger.warn(
        `Consumer "${config.consumer}" not found on stream "${config.stream}", creating it`,
      );
    }

    await manager.consumers.add(config.stream, {
      durable_name: config.consumer,
      ack_policy: AckPolicy.Explicit,
      deliver_policy: DeliverPolicy.All,
      max_ack_pending: config.maxAckPending,
      ack_wait: this.millisecondsToNanoseconds(config.ackWaitMs ?? 30_000),
    });
  }

  private async ensureStreamExists(config: IngestionConfig): Promise<void> {
    const manager = this.natsJetStreamService.getJetStreamManager();

    try {
      await manager.streams.info(config.stream);
      return;
    } catch {
      this.logger.warn(`Stream "${config.stream}" not found, creating it`);
    }

    await manager.streams.add({
      name: config.stream,
      subjects: config.subjects,
      storage: StorageType.File,
      retention: RetentionPolicy.Limits,
      discard: DiscardPolicy.Old,
      max_age: 7 * 24 * 60 * 60 * 1_000_000_000,
    });

    this.logger.log(
      `Stream "${config.stream}" created with subjects: ${config.subjects.join(", ")}`,
    );
  }

  private async startWorker(
    workerIndex: number,
    config: IngestionConfig,
  ): Promise<void> {
    this.logger.log(`JetStream worker #${workerIndex} started`);

    while (this.running) {
      try {
        await this.consumeBatch(workerIndex, config);
      } catch (error) {
        this.logger.error(`JetStream worker #${workerIndex} failed`, error);
        await this.sleep(1000);
      }
    }

    this.logger.log(`JetStream worker #${workerIndex} stopped`);
  }

  private async consumeBatch(
    workerIndex: number,
    config: IngestionConfig,
  ): Promise<void> {
    const consumer = await this.getConsumer(config);

    const messages = await consumer.fetch({
      max_messages: config.batchSize,
      expires: Math.max(config.flushIntervalMs, 1000),
    });

    const rawMessages: JsMsg[] = [];
    const logs: StoredLog[] = [];

    for await (const message of messages) {
      try {
        const log = this.logNormalizerService.normalize(message);

        logs.push(log);
        rawMessages.push(message);
      } catch (error) {
        await this.handleMalformedMessage(message, error, config);
      }
    }

    if (logs.length === 0) {
      return;
    }

    await this.writeAndAck(workerIndex, config, logs, rawMessages);
  }

  private async getConsumer(config: IngestionConfig): Promise<Consumer> {
    return this.natsJetStreamService
      .getJetStream()
      .consumers.get(config.stream, config.consumer);
  }

  private async writeAndAck(
    workerIndex: number,
    config: IngestionConfig,
    logs: StoredLog[],
    messages: JsMsg[],
  ): Promise<void> {
    try {
      await this.mongoLogWriterService.write(logs);

      for (const message of messages) {
        message.ack();
      }

      this.storageMetricsService.incrementIngestedMessages(
        config.consumer,
        messages.length,
      );
    } catch (error) {
      this.logger.error(
        `Mongo write failed in worker #${workerIndex}. NAK ${messages.length} message(s).`,
        error,
      );

      this.storageMetricsService.incrementFailedMessages(
        config.consumer,
        messages.length,
      );

      for (const message of messages) {
        this.safeNak(message);
      }
    }
  }

  private async handleMalformedMessage(
    message: JsMsg,
    error: unknown,
    config: IngestionConfig,
  ): Promise<void> {
    if (error instanceof MalformedLogMessageError) {
      this.logger.warn(error.message);
    } else {
      this.logger.error("Unexpected error while normalizing message", error);
    }

    this.storageMetricsService.incrementFailedMessages(config.consumer);

    if (config.malformedMessageStrategy === "ack") {
      message.ack();
      return;
    }

    if (config.malformedMessageStrategy === "nak") {
      this.safeNak(message);
      return;
    }

    this.safeTerm(message);
  }

  private safeNak(message: JsMsg): void {
    try {
      message.nak();
    } catch (error) {
      this.logger.error("Unable to NAK JetStream message", error);
    }
  }

  private safeTerm(message: JsMsg): void {
    try {
      message.term();
    } catch (error) {
      this.logger.error("Unable to TERM JetStream message", error);
    }
  }

  private millisecondsToNanoseconds(milliseconds: number): number {
    return milliseconds * 1_000_000;
  }

  private sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
