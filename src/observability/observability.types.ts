export interface JetStreamConsumerObservation {
  stream: string;
  consumer: string;
  pending: number;
  ackPending: number;
  backlog: number;
  delivered: number;
  redelivered: number;
  waiting: number;
  checkedAt: Date;
}
export interface QueuePendingResponse {
  streams: JetStreamConsumerObservation[];
  totalPending: number;
  totalAckPending: number;
  totalBacklog: number;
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
