import { Interval } from "@nestjs/schedule";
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
  private readiness?: { until: number; value: Promise<boolean> };
  async ready(): Promise<boolean> {
    if (!this.readiness || this.readiness.until < Date.now()) {
      const value = Promise.all([
        this.mongoDbObservabilityService.ping(),
        this.jetStreamObservabilityService.enabled()
          ? this.jetStreamObservabilityService
              .getQueuePending()
              .then((queue) => queue.available)
          : true,
      ])
        .then(([mongo, queue]) => Boolean(mongo && queue))
        .catch(() => false);
      this.readiness = { until: Date.now() + 2000, value };
    }
    return this.readiness.value;
  }
  @Interval(60_000)
  async sampleStorage(): Promise<void> {
    await this.getStorageObservation();
  }
  async getSummary(): Promise<ObservabilitySummary> {
    const [queue, mongodb, storage, maintenance] = await Promise.all([
      this.jetStreamObservabilityService.getQueuePending(),
      this.mongoDbObservabilityService.getMongoObservation(),
      this.getStorageObservation(),
      this.getMaintenanceObservation(),
    ]);
    return {
      status:
        mongodb.connected &&
        (!this.jetStreamObservabilityService.enabled() || queue.available) &&
        !storage.collections.failed
          ? "ok"
          : "degraded",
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
    const sortedCollections = collections
      .filter((item) => item.status !== "dropped")
      .sort((a, b) => a.periodStart.getTime() - b.periodStart.getTime());
    const failed = sortedCollections.filter((c) => c.status === "error").length;
    const expired = config.retention.enabled
      ? sortedCollections.filter(
          (c) =>
            c.periodEnd.getTime() <
            Date.now() - config.retention.retentionDays * 86400000,
        ).length
      : 0;
    for (const [status, count] of Object.entries({
      total: collections.length,
      active: activeCollections.length,
      error: failed,
      expired,
    }))
      this.storageMetricsService.setStorageCollectionsTotal(status, count);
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
        failed,
        expired,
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
