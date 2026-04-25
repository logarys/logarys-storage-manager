import { Injectable } from "@nestjs/common";
import { hostname } from "os";
import { StorageConfigService } from "../config/storage-config.service";
import { MongoLockService } from "../lock/mongo-lock.service";
import { MaintenanceRunRegistryService } from "../maintenance/maintenance-run-registry.service";
import { CollectionRegistryService } from "../storage/collection-registry.service";
import { JetStreamObservabilityService } from "./jetstream-observability.service";
import { MongoDbObservabilityService } from "./mongodb-observability.service";
import {
  MaintenanceObservation,
  ObservabilitySummary,
  StorageObservation,
} from "./observability.types";
import { StorageMetricsService } from "./storage-metrics.service";

@Injectable()
export class ObservabilityService {
  private readonly startedAt = new Date();
  constructor(
    private readonly storageConfigService: StorageConfigService,
    private readonly collectionRegistryService: CollectionRegistryService,
    private readonly maintenanceRunRegistryService: MaintenanceRunRegistryService,
    private readonly mongoLockService: MongoLockService,
    private readonly jetStreamObservabilityService: JetStreamObservabilityService,
    private readonly mongoDbObservabilityService: MongoDbObservabilityService,
    private readonly storageMetricsService: StorageMetricsService,
  ) {}
  async getSummary(): Promise<ObservabilitySummary> {
    const [queue, mongodb, storage, maintenance] = await Promise.all([
      this.jetStreamObservabilityService.getQueuePending(),
      this.mongoDbObservabilityService.getMongoObservation(),
      this.getStorageObservation(),
      this.getMaintenanceObservation(),
    ]);
    for (const stream of queue.streams)
      this.storageMetricsService.setJetStreamQueue(
        stream.stream,
        stream.consumer,
        {
          pending: stream.pending,
          ackPending: stream.ackPending,
          backlog: stream.backlog,
        },
      );
    this.storageMetricsService.setStorageCollectionsTotal(
      "active",
      storage.collections.active,
    );
    this.storageMetricsService.setStorageCollectionsTotal(
      "total",
      storage.collections.total,
    );
    return {
      status: mongodb.connected ? "ok" : "degraded",
      instance: {
        id: this.mongoLockService.getInstanceId(),
        hostname: hostname(),
        uptimeSeconds: Math.floor(process.uptime()),
        startedAt: this.startedAt,
      },
      queue,
      mongodb,
      storage,
      maintenance,
      checkedAt: new Date(),
    };
  }
  async getStorageObservation(): Promise<StorageObservation> {
    const config = await this.storageConfigService.getConfig();
    const collections = await this.collectionRegistryService.findAll();
    const activeCollections = collections.filter(
      (collection) => collection.status === "active",
    );
    const sortedCollections = [...collections].sort(
      (a, b) => a.periodStart.getTime() - b.periodStart.getTime(),
    );
    return {
      rotation: {
        period: config.rotation.period,
        dateField: config.rotation.dateField,
      },
      retention: {
        enabled: config.retention.enabled,
        retentionDays: config.retention.retentionDays,
        runAt: config.retention.runAt,
        timezone: config.retention.timezone,
      },
      indexes: {
        common: config.indexes.common,
        payload: config.indexes.payload,
        ensureMode: config.indexes.ensureMode,
      },
      collections: {
        total: collections.length,
        active: activeCollections.length,
        oldest: sortedCollections[0]?.name,
        newest: sortedCollections[sortedCollections.length - 1]?.name,
      },
    };
  }
  async getMaintenanceObservation(): Promise<MaintenanceObservation> {
    const [lastRetentionRun, locks] = await Promise.all([
      this.maintenanceRunRegistryService.findLastRun("retention"),
      this.mongoLockService.listLocks(),
    ]);
    return { lastRetentionRun, locks };
  }
}
