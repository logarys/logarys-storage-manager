import { JsMsg } from "nats";
import { StoredLog } from "../storage/storage.types";

export interface IngestionConfig {
  enabled: boolean;

  stream: string;
  consumer: string;
  subjects: string[];

  batchSize: number;
  flushIntervalMs: number;

  workers: number;

  maxAckPending?: number;
  ackWaitMs?: number;

  malformedMessageStrategy: "ack" | "term" | "nak";
}

export interface NormalizedJetStreamLog {
  log: StoredLog;
  rawMessage: JsMsg;
}

export interface IncomingLogMessage {
  eventId?: string;
  tenantId?: string;
  app?: string;
  service?: string;
  source?: string;
  level?: string;
  message?: string;
  createdAt?: string | Date;
  traceId?: string;
  requestId?: string;
  userId?: string;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}
