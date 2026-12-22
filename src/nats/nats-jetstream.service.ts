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
    const user = process.env.NATS_USER,
      pass = process.env.NATS_PASSWORD;
    const caFile = process.env.NATS_TLS_CA_FILE;
    if (Boolean(user) !== Boolean(pass))
      throw new Error("Incomplete NATS authentication configuration");
    const options: ConnectionOptions = {
      ...(user ? { user, pass } : {}),
      ...(caFile ? { tls: { caFile } } : {}),
      maxReconnectAttempts: -1,
      servers,
      name: process.env.NATS_CLIENT_NAME ?? "logarys-storage-manager",
    };
    for (let attempt = 0; ; attempt++) {
      try {
        this.connection = await connect(options);
        break;
      } catch {
        if (attempt >= 9) throw new Error("NATS initialization failed");
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(500 * 2 ** attempt, 5000)),
        );
      }
    }
    this.jetstream = this.connection.jetstream();
    this.jetstreamManager = await this.connection.jetstreamManager();
    this.logger.log("Connected to NATS");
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
