export type RotationPeriod = "hourly" | "daily" | "weekly" | "monthly";
export type RotationDateField = "createdAt" | "receivedAt";
export type IndexEnsureMode = "sync" | "async" | "disabled";

export interface StorageRotationConfig {
  period: RotationPeriod;
  dateField: RotationDateField;
}
export interface StorageRetentionConfig {
  enabled: boolean;
  retentionDays: number;
  runAt: string[];
  timezone: string;
}
export interface StorageIndexesConfig {
  common: boolean;
  payload: string[];
  ensureMode: IndexEnsureMode;
}
export interface StorageMaintenanceConfig {
  enabled: boolean;
  leaderLockTtlMs: number;
}
export interface StorageMongoWriteConcernConfig {
  w: number | "majority";
}
export interface StorageMongoConfig {
  database: string;
  collectionPrefix: string;
  writeConcern: StorageMongoWriteConcernConfig;
}

export interface StorageConfig {
  _id: "default";
  mongodb: StorageMongoConfig;
  rotation: StorageRotationConfig;
  retention: StorageRetentionConfig;
  indexes: StorageIndexesConfig;
  maintenance: StorageMaintenanceConfig;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_STORAGE_CONFIG: Omit<
  StorageConfig,
  "createdAt" | "updatedAt"
> = {
  _id: "default",

  mongodb: {
    database: "logarys",
    collectionPrefix: "logs",
    writeConcern: {
      w: "majority",
    },
  },

  rotation: {
    period: "daily",
    dateField: "receivedAt",
  },

  retention: {
    enabled: true,
    retentionDays: 30,
    runAt: ["02:00"],
    timezone: "Europe/Paris",
  },

  indexes: {
    common: true,
    payload: [],
    ensureMode: "async",
  },

  maintenance: {
    enabled: true,
    leaderLockTtlMs: 60_000,
  },
};
