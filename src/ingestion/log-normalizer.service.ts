import { Injectable } from "@nestjs/common";
import { JsMsg } from "nats";
import { StoredLog } from "../storage/storage.types";
import { MalformedLogMessageError } from "./ingestion.errors";
import { IncomingLogMessage } from "./ingestion.types";

@Injectable()
export class LogNormalizerService {
  normalize(message: JsMsg): StoredLog {
    const decoded = this.decodeMessage(message);
    const receivedAt = new Date();
    const createdAt = this.normalizeDate(decoded.createdAt) ?? receivedAt;
    return {
      eventId: this.normalizeString(decoded.eventId),
      tenantId: this.normalizeString(decoded.tenantId),
      app: this.normalizeString(decoded.app),
      service: this.normalizeString(decoded.service),
      source: this.normalizeString(decoded.source),
      level: this.normalizeString(decoded.level),
      message: this.normalizeString(decoded.message),
      createdAt,
      receivedAt,
      traceId: this.normalizeString(decoded.traceId),
      requestId: this.normalizeString(decoded.requestId),
      userId: this.normalizeString(decoded.userId),
      payload: this.normalizePayload(decoded),
    };
  }
  private decodeMessage(message: JsMsg): IncomingLogMessage {
    const raw = message.string();
    if (!raw) throw new MalformedLogMessageError("JetStream message is empty");
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!this.isObject(parsed))
        throw new MalformedLogMessageError(
          "JetStream message must be a JSON object",
        );
      return parsed as IncomingLogMessage;
    } catch (error) {
      if (error instanceof MalformedLogMessageError) throw error;
      throw new MalformedLogMessageError(
        "Unable to parse JetStream message as JSON",
      );
    }
  }
  private normalizePayload(
    message: IncomingLogMessage,
  ): Record<string, unknown> {
    if (this.isObject(message.payload)) return message.payload;
    const {
      eventId,
      tenantId,
      app,
      service,
      source,
      level,
      message: logMessage,
      createdAt,
      traceId,
      requestId,
      userId,
      payload,
      ...rest
    } = message;
    return rest;
  }
  private normalizeDate(value: unknown): Date | null {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value !== "string") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  private normalizeString(value: unknown): string | undefined {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  private isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}
