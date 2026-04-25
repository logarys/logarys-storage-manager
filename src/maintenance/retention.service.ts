import { Injectable, Logger } from "@nestjs/common";
import { StorageConfigService } from "../config/storage-config.service";
import { StorageConfig } from "../config/storage-config.types";
import { MongoDbService } from "../mongodb/mongodb.service";
import { CollectionRegistryService } from "../storage/collection-registry.service";
import { LogCollectionMetadata } from "../storage/storage.types";
import { RetentionRunResult } from "./maintenance.types";

@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);
  constructor(
    private readonly mongoDbService: MongoDbService,
    private readonly storageConfigService: StorageConfigService,
    private readonly collectionRegistryService: CollectionRegistryService,
  ) {}
  async purgeExpiredCollections(
    config?: StorageConfig,
    options: { dryRun?: boolean } = {},
  ): Promise<RetentionRunResult> {
    const startedAt = new Date();
    const activeConfig =
      config ?? (await this.storageConfigService.getConfig());
    const dryRun = options.dryRun ?? false;
    const thresholdDate = new Date(
      startedAt.getTime() -
        activeConfig.retention.retentionDays * 24 * 60 * 60 * 1000,
    );
    const collections = await this.collectionRegistryService.findActive();
    const expired = collections.filter(
      (collection) => collection.periodEnd < thresholdDate,
    );
    const droppedCollections: string[] = [];
    const failedCollections: { name: string; error: string }[] = [];
    for (const metadata of expired) {
      try {
        if (!dryRun) {
          await this.dropCollection(metadata);
          await this.collectionRegistryService.markDropped(metadata.name);
        }
        droppedCollections.push(metadata.name);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failedCollections.push({ name: metadata.name, error: message });
        await this.collectionRegistryService.markError(metadata.name);
        this.logger.error(
          `Unable to drop expired collection "${metadata.name}"`,
          error,
        );
      }
    }
    const finishedAt = new Date();
    return {
      startedAt,
      finishedAt,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      dryRun,
      retentionDays: activeConfig.retention.retentionDays,
      thresholdDate,
      scannedCollections: collections.length,
      droppedCollections,
      failedCollections,
    };
  }
  private async dropCollection(metadata: LogCollectionMetadata): Promise<void> {
    if (!(await this.collectionExists(metadata.name))) {
      this.logger.warn(`Collection "${metadata.name}" does not exist anymore`);
      return;
    }
    await this.mongoDbService.getDb().dropCollection(metadata.name);
    this.logger.log(`Dropped expired collection "${metadata.name}"`);
  }
  private async collectionExists(name: string): Promise<boolean> {
    return (
      (
        await this.mongoDbService
          .getDb()
          .listCollections({ name }, { nameOnly: true })
          .toArray()
      ).length > 0
    );
  }
}
