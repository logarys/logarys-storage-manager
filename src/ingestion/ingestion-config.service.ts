import { Injectable } from "@nestjs/common";
import { IngestionConfig } from "./ingestion.types";

@Injectable()
export class IngestionConfigService {
  getConfig(): IngestionConfig {
    return {
      enabled: this.getBooleanEnv("INGESTION_ENABLED", true),

      stream: process.env.NATS_STREAM ?? "LOGS",
      consumer: process.env.NATS_CONSUMER ?? "logarys-storage-manager",
      subjects: this.getSubjectsEnv("NATS_SUBJECTS", ["logs.>"]),

      batchSize: this.getNumberEnv("INGESTION_BATCH_SIZE", 500),
      flushIntervalMs: this.getNumberEnv("INGESTION_FLUSH_INTERVAL_MS", 75),

      workers: this.getNumberEnv("INGESTION_WORKERS", 1),

      maxAckPending: this.getNumberEnv("INGESTION_MAX_ACK_PENDING", 5000),
      ackWaitMs: this.getNumberEnv("INGESTION_ACK_WAIT_MS", 30_000),

      malformedMessageStrategy: this.getMalformedStrategyEnv(
        "INGESTION_MALFORMED_MESSAGE_STRATEGY",
        "term",
      ),
    };
  }

  private getSubjectsEnv(name: string, defaultValue: string[]): string[] {
    const value = process.env[name];

    if (!value) {
      return defaultValue;
    }

    const subjects = value
      .split(",")
      .map((subject) => subject.trim())
      .filter(Boolean);

    return subjects.length > 0 ? subjects : defaultValue;
  }
  private getNumberEnv(name: string, defaultValue: number): number {
    const value = process.env[name];
    if (!value) return defaultValue;
    const parsed = Number(value);
    if (
      !Number.isSafeInteger(parsed) ||
      parsed < 1 ||
      (name === "INGESTION_BATCH_SIZE" && parsed > 50000) ||
      (name === "INGESTION_WORKERS" && parsed > 128)
    )
      throw new Error("Invalid " + name);
    return parsed;
  }
  private getBooleanEnv(name: string, defaultValue: boolean): boolean {
    const value = process.env[name];
    return value
      ? ["1", "true", "yes", "on"].includes(value.toLowerCase())
      : defaultValue;
  }
  private getMalformedStrategyEnv(
    name: string,
    defaultValue: IngestionConfig["malformedMessageStrategy"],
  ): IngestionConfig["malformedMessageStrategy"] {
    const value = process.env[name];
    return value === "ack" || value === "term" || value === "nak"
      ? value
      : defaultValue;
  }
}
