import { CollectionRegistryService } from "../storage/collection-registry.service";
import { StorageMetricsService } from "../observability/storage-metrics.service";
import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { randomUUID } from "crypto";
import { StorageConfigService } from "../config/storage-config.service";
import { MongoLockService } from "../lock/mongo-lock.service";
import { MaintenanceRunRegistryService } from "./maintenance-run-registry.service";
import { RetentionService } from "./retention.service";

@Injectable()
export class MaintenanceSchedulerService {
  private readonly logger = new Logger(MaintenanceSchedulerService.name);
  private lastRetentionRunMinute: string | null = null;
  constructor(
    private readonly collections: CollectionRegistryService,
    private readonly metrics: StorageMetricsService,
    private readonly storageConfigService: StorageConfigService,
    private readonly retentionService: RetentionService,
    private readonly lockService: MongoLockService,
    private readonly runRegistryService: MaintenanceRunRegistryService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    const config = await this.storageConfigService.getConfig();
    if (!config.maintenance.enabled || !config.retention.enabled) return;
    const currentMinuteKey = this.getCurrentMinuteKey(
      config.retention.timezone,
    );
    if (this.lastRetentionRunMinute === currentMinuteKey) return;
    const retryOnly = !this.shouldRunNow(
      config.retention.runAt,
      config.retention.timezone,
    );
    if (retryOnly && !(await this.collections.hasDueRetry())) return;
    this.lastRetentionRunMinute = currentMinuteKey;
    await this.lockService.withLock(
      "maintenance:retention",
      config.maintenance.leaderLockTtlMs,
      async (assertLease) => {
        const startedAt = new Date();
        try {
          const result = await this.retentionService.purgeExpiredCollections(
            config,
            { assertLease, retryOnly },
          );
          this.metrics.incrementRetentionRun(
            result.failedCollections.length ? "error" : "success",
          );
          this.metrics.observeRetentionDuration(result.durationMs / 1000);
          await this.runRegistryService.saveRun({
            _id: randomUUID(),
            type: "retention",
            status: result.failedCollections.length > 0 ? "error" : "success",
            startedAt: result.startedAt,
            finishedAt: result.finishedAt,
            durationMs: result.durationMs,
            result: { ...result },
          });
        } catch (error) {
          const finishedAt = new Date();
          this.metrics.incrementRetentionRun("error");
          this.logger.error("Scheduled retention failed");
          await this.runRegistryService.saveRun({
            _id: randomUUID(),
            type: "retention",
            status: "error",
            startedAt,
            finishedAt,
            durationMs: finishedAt.getTime() - startedAt.getTime(),
            error: "Scheduled retention failed",
          });
        }
      },
    );
  }
  private shouldRunNow(runAt: string[], timezone: string): boolean {
    return runAt.includes(this.getCurrentTimeHHmm(timezone));
  }
  private getCurrentMinuteKey(timezone: string): string {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  }
  private getCurrentTimeHHmm(timezone: string): string {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  }
}
