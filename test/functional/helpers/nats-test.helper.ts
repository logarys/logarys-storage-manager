import {
  connect,
  DiscardPolicy,
  JetStreamClient,
  JetStreamManager,
  NatsConnection,
  RetentionPolicy,
  StorageType,
  StringCodec,
} from "nats";

export class NatsTestHelper {
  private connection: NatsConnection | null = null;
  private manager: JetStreamManager | null = null;
  private jetstream: JetStreamClient | null = null;
  private readonly codec = StringCodec();

  constructor(private readonly url: string) {}

  async connect(): Promise<void> {
    this.connection = await connect({
      servers: this.url,
      name: "logarys-functional-tests",
    });
    this.manager = await this.connection.jetstreamManager();
    this.jetstream = this.connection.jetstream();
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.drain();
    }

    this.connection = null;
    this.manager = null;
    this.jetstream = null;
  }

  async recreateStream(stream: string, subjects: string[]): Promise<void> {
    const manager = this.getManager();

    await this.deleteStream(stream);

    const streams = await manager.streams.list().next();

    for (const item of streams) {
      const existingName = item.config.name;

      if (!existingName.startsWith("LOGS")) {
        continue;
      }

      if (existingName === stream) {
        continue;
      }

      try {
        await manager.streams.delete(existingName);
      } catch {
        // Ignore cleanup errors in functional tests.
      }
    }

    await manager.streams.add({
      name: stream,
      subjects,
      storage: StorageType.File,
      retention: RetentionPolicy.Limits,
      discard: DiscardPolicy.Old,
      max_age: 7 * 24 * 60 * 60 * 1_000_000_000,
    });
  }

  async deleteStream(stream: string): Promise<void> {
    try {
      await this.getManager().streams.delete(stream);
    } catch {
      // Stream may not exist.
    }
  }

  async publishJson(subject: string, payload: unknown): Promise<void> {
    await this.getJetStream().publish(
      subject,
      this.codec.encode(JSON.stringify(payload)),
    );
  }

  async publishRaw(subject: string, payload: string): Promise<void> {
    await this.getJetStream().publish(subject, this.codec.encode(payload));
  }

  async waitForConsumer(
    stream: string,
    consumer: string,
    timeoutMs = 10_000,
  ): Promise<void> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < timeoutMs) {
      try {
        await this.getManager().consumers.info(stream, consumer);
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    throw new Error(`Consumer ${consumer} was not ready after ${timeoutMs}ms`);
  }

  async getConsumerInfo(stream: string, consumer: string) {
    return this.getManager().consumers.info(stream, consumer);
  }

  private getManager(): JetStreamManager {
    if (!this.manager) {
      throw new Error("NATS manager is not initialized");
    }

    return this.manager;
  }

  private getJetStream(): JetStreamClient {
    if (!this.jetstream) {
      throw new Error("JetStream is not initialized");
    }

    return this.jetstream;
  }
}
