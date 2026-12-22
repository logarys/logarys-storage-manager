import { MongoLogWriterService } from "../storage/mongo-log-writer.service";
import { StorageMetricsService } from "../observability/storage-metrics.service";
import { Body, Controller, Get, Post, ConflictException } from "@nestjs/common";
import { IsBoolean, IsOptional } from "class-validator";
import { randomUUID } from "crypto";
import { StorageConfigService } from "../config/storage-config.service";
import { MongoLockService } from "../lock/mongo-lock.service";
import { RetentionRunResult } from "./maintenance.types";
import { MaintenanceRunRegistryService } from "./maintenance-run-registry.service";
import { RetentionService } from "./retention.service";

class RunRetentionDto {
  @IsOptional() @IsBoolean() dryRun?: boolean;
}

@Controller("storage/maintenance")
export class MaintenanceController {
  constructor(
    private readonly writer: MongoLogWriterService,
    private readonly metrics: StorageMetricsService,
    private readonly storageConfigService: StorageConfigService,
    private readonly retentionService: RetentionService,
    private readonly lockService: MongoLockService,
    private readonly runRegistryService: MaintenanceRunRegistryService,
  ) {}
  @Post("retention/run")
  async runRetention(
    @Body() dto: RunRetentionDto,
  ): Promise<RetentionRunResult & { skipped?: boolean; reason?: string }> {
    const config = await this.storageConfigService.getConfig();
    const result = await this.lockService.withLock(
      "maintenance:retention",
      config.maintenance.leaderLockTtlMs,
      async (assertLease) => {
        const result = await this.retentionService.purgeExpiredCollections(
          config,
          { dryRun: dto.dryRun ?? false, assertLease },
        );
        await this.runRegistryService.saveRun({
          _id: randomUUID(),
          type: "retention",
          status: result.failedCollections.length > 0 ? "error" : "success",
          startedAt: result.startedAt,
          finishedAt: result.finishedAt,
          durationMs: result.durationMs,
          result: { ...result },
        });
        this.metrics.incrementRetentionRun(
          result.failedCollections.length ? "error" : "success",
        );
        this.metrics.observeRetentionDuration(result.durationMs / 1000);
        return result;
      },
    );
    if (result) return result;
    const now = new Date();
    return {
      skipped: true,
      reason: "Retention maintenance is already running on another instance",
      startedAt: now,
      finishedAt: now,
      durationMs: 0,
      dryRun: dto.dryRun ?? false,
      retentionDays: config.retention.retentionDays,
      thresholdDate: now,
      scannedCollections: 0,
      droppedCollections: [],
      failedCollections: [],
    };
  }
  @Post("reindex")
  async reindex() {
    const config = await this.storageConfigService.getConfig();
    const result = await this.lockService.withLock(
      "maintenance:retention",
      config.maintenance.leaderLockTtlMs,
      (assertLease) => this.writer.reindex(assertLease),
    );
    if (!result)
      throw new ConflictException("Storage maintenance already running");
    return result;
  }
  @Get("runs") async findLastRuns() {
    return this.runRegistryService.findLastRuns();
  }
  @Get("retention/last-run") async findLastRetentionRun() {
    return this.runRegistryService.findLastRun("retention");
  }
  @Get("locks") async findLocks() {
    return this.lockService.listLocks();
  }
}
