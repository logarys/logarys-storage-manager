import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { JsMsg } from "nats";
import { StoredLog } from "../storage/storage.types";
import { MalformedLogMessageError } from "./ingestion.errors";
import { IncomingLogMessage } from "./ingestion.types";

@Injectable()
export class LogNormalizerService {
  normalize(message: JsMsg): StoredLog {
    const decoded = this.decodeMessage(message);
    const receivedAt =
      this.normalizeDate(decoded.receivedAt) ??
      (message.info?.timestampNanos
        ? new Date(message.info.timestampNanos / 1e6)
        : new Date());
    const pipelineId = this.normalizeString(decoded.pipelineId);
    const payload = this.normalizePayload(decoded);
    const normalized = this.isObject(payload.normalizedLog)
      ? payload.normalizedLog
      : {};
    const createdAt =
      this.normalizeDate(normalized.timestamp) ??
      this.normalizeDate(decoded.createdAt) ??
      receivedAt;
    // The pipeline is authenticated at the producer. Never trust a nested override.
    if (pipelineId) payload.pipelineId = pipelineId;
    else delete payload.pipelineId;
    const eventId =
      this.normalizeString(decoded.eventId) ??
      (message.info?.streamSequence
        ? "js:" +
          message.info.stream +
          ":" +
          message.info.streamSequence +
          ":" +
          message.info.timestampNanos
        : undefined);
    if (!eventId || eventId.length > 256)
      throw new MalformedLogMessageError("Missing or invalid event identity");
    const { receivedAt: ignored, ...original } = decoded;
    // The producer can generate a different timestamp when retrying the same
    // input. Verify the rest of the content even if the fingerprint is reused.
    if (
      pipelineId &&
      this.isObject(original.normalizedLog) &&
      typeof decoded.eventFingerprint === "string" &&
      /^[a-f0-9]{64}$/.test(decoded.eventFingerprint)
    ) {
      const { timestamp: generated, ...content } = original.normalizedLog;
      original.normalizedLog = content;
    }
    const canonical = JSON.stringify(original, (_key, value) =>
      this.isObject(value)
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, value[key]]),
          )
        : value,
    );
    const eventFingerprint = createHash("sha256")
      .update(canonical)
      .digest("hex");
    payload.normalizedLog = {
      ...normalized,
      timestamp: createdAt.toISOString(),
      ...(!this.isObject(payload.normalizedLog)
        ? {
            level: this.normalizeString(decoded.level)?.toUpperCase(),
            message: this.normalizeString(decoded.message),
            service: this.normalizeString(decoded.service),
            source: this.normalizeString(decoded.source),
          }
        : {}),
    };
    return {
      eventId,
      eventFingerprint,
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
      payload,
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
    if (this.isObject(message.payload)) return { ...message.payload };
    const {
      eventId,
      eventFingerprint,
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
