export interface JetStreamConsumerObservation {
  available: boolean;
  oldestPendingSeconds: number | null;
  stream: string;
  consumer: string;
  pending: number | null;
  ackPending: number | null;
  backlog: number | null;
  delivered: number | null;
  redelivered: number | null;
  waiting: number | null;
  checkedAt: Date;
}
export interface QueuePendingResponse {
  available: boolean;
  streams: JetStreamConsumerObservation[];
  totalPending: number | null;
  totalAckPending: number | null;
  totalBacklog: number | null;
  checkedAt: Date;
}
export interface MongoDbObservation {
  connected: boolean;
  database: string;
  collections: {
    totalRegistered: number;
    activeRegistered: number;
    physicalCollections: number;
  };
  storageSize?: number;
  dataSize?: number;
  indexSize?: number;
  checkedAt: Date;
}
export interface StorageObservation {
  rotation: { period: string; dateField: string };
  retention: {
    enabled: boolean;
    retentionDays: number;
    runAt: string[];
    timezone: string;
  };
  indexes: { common: boolean; payload: string[]; ensureMode: string };
  collections: {
    total: number;
    active: number;
    failed: number;
    expired: number;
    oldest?: string;
    newest?: string;
  };
}
export interface MaintenanceObservation {
  lastRetentionRun: unknown | null;
  locks: unknown[];
}
export interface ObservabilitySummary {
  status: "ok" | "degraded";
  instance: {
    id: string;
    hostname: string;
    uptimeSeconds: number;
    startedAt: Date;
  };
  queue: QueuePendingResponse;
  mongodb: MongoDbObservation;
  storage: StorageObservation;
  maintenance: MaintenanceObservation;
  checkedAt: Date;
}
