import { ObjectId } from "mongodb";
import { RotationPeriod } from "../config/storage-config.types";

export interface StoredLog {
  _id?: ObjectId;
  eventId: string;
  eventFingerprint: string;
  tenantId?: string;
  app?: string;
  service?: string;
  source?: string;
  level?: string;
  message?: string;
  createdAt: Date;
  receivedAt: Date;
  traceId?: string;
  requestId?: string;
  userId?: string;
  payload: Record<string, unknown>;
}

export interface LogCollectionMetadata {
  _id: string;
  name: string;
  period: RotationPeriod;
  periodStart: Date;
  periodEnd: Date;
  status: "active" | "closed" | "dropped" | "error";
  indexesVersion: number;
  eventBoundsVersion?: 1;
  minEventTime?: Date;
  maxEventTime?: Date;
  retryAt?: Date;
  failures?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ResolvedLogCollection {
  name: string;
  period: RotationPeriod;
  periodStart: Date;
  periodEnd: Date;
}
