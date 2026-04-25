import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from "@nestjs/common";
import {
  connect,
  ConnectionOptions,
  JetStreamClient,
  JetStreamManager,
  NatsConnection,
} from "nats";

@Injectable()
export class NatsJetStreamService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(NatsJetStreamService.name);
  private connection: NatsConnection | null = null;
  private jetstream: JetStreamClient | null = null;
  private jetstreamManager: JetStreamManager | null = null;

  async onModuleInit(): Promise<void> {
    const servers = process.env.NATS_URL ?? "nats://localhost:4222";
    const options: ConnectionOptions = {
      servers,
      name: process.env.NATS_CLIENT_NAME ?? "logarys-storage-manager",
    };
    this.connection = await connect(options);
    this.jetstream = this.connection.jetstream();
    this.jetstreamManager = await this.connection.jetstreamManager();
    this.logger.log(`Connected to NATS at "${servers}"`);
  }
  async onApplicationShutdown(): Promise<void> {
    if (!this.connection) return;
    await this.connection.drain();
    this.connection = null;
    this.jetstream = null;
    this.jetstreamManager = null;
  }
  getConnection(): NatsConnection {
    if (!this.connection) throw new Error("NATS connection is not initialized");
    return this.connection;
  }
  getJetStream(): JetStreamClient {
    if (!this.jetstream) throw new Error("JetStream client is not initialized");
    return this.jetstream;
  }
  getJetStreamManager(): JetStreamManager {
    if (!this.jetstreamManager)
      throw new Error("JetStream manager is not initialized");
    return this.jetstreamManager;
  }
}
