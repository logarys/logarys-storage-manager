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
    if (
      this.lastRetentionRunMinute === currentMinuteKey ||
      !this.shouldRunNow(config.retention.runAt, config.retention.timezone)
    )
      return;
    this.lastRetentionRunMinute = currentMinuteKey;
    const lock = await this.lockService.acquireLock(
      "maintenance:retention",
      config.maintenance.leaderLockTtlMs,
    );
    if (!lock) return;
    const startedAt = new Date();
    try {
      const result =
        await this.retentionService.purgeExpiredCollections(config);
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
      this.logger.error("Scheduled retention failed", error);
      await this.runRegistryService.saveRun({
        _id: randomUUID(),
        type: "retention",
        status: "error",
        startedAt,
        finishedAt,
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await this.lockService.releaseLock("maintenance:retention");
    }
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
