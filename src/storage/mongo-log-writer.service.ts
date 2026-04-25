import { Injectable, Logger, Optional } from "@nestjs/common";
import { Collection, MongoBulkWriteError } from "mongodb";
import { StorageConfigService } from "../config/storage-config.service";
import { StorageConfig } from "../config/storage-config.types";
import { MongoDbService } from "../mongodb/mongodb.service";
import { StorageMetricsService } from "../observability/storage-metrics.service";
import { CollectionRegistryService } from "./collection-registry.service";
import { CollectionResolverService } from "./collection-resolver.service";
import { ResolvedLogCollection, StoredLog } from "./storage.types";

@Injectable()
export class MongoLogWriterService {
  private readonly logger = new Logger(MongoLogWriterService.name);
  private readonly ensuredIndexes = new Set<string>();
  constructor(
    private readonly mongoDbService: MongoDbService,
    private readonly configService: StorageConfigService,
    private readonly collectionResolver: CollectionResolverService,
    private readonly collectionRegistry: CollectionRegistryService,
    @Optional() private readonly storageMetricsService?: StorageMetricsService,
  ) {}

  async write(logs: StoredLog[]): Promise<void> {
    if (logs.length === 0) return;
    const config = await this.configService.getConfig();
    const groupedLogs = this.groupLogsByCollection(logs, config);
    for (const [collectionName, group] of groupedLogs.entries()) {
      await this.writeCollectionBatch(
        collectionName,
        group.resolved,
        group.logs,
        config,
      );
    }
  }

  private async writeCollectionBatch(
    collectionName: string,
    resolved: ResolvedLogCollection,
    logs: StoredLog[],
    config: StorageConfig,
  ): Promise<void> {
    await this.collectionRegistry.registerCollection(resolved);
    const collection =
      this.mongoDbService.getCollection<StoredLog>(collectionName);
    if (config.indexes.ensureMode === "sync")
      await this.ensureIndexes(collectionName, collection, config);
    const start = process.hrtime.bigint();
    try {
      await collection.insertMany(logs, {
        ordered: false,
        writeConcern: config.mongodb.writeConcern,
      });
      this.storageMetricsService?.incrementInsertedDocuments(
        collectionName,
        logs.length,
      );
    } catch (error) {
      this.storageMetricsService?.incrementMongoInsertErrors(collectionName);
      if (this.isOnlyDuplicateKeyBulkError(error))
        this.logger.warn(
          `Duplicate logs ignored in collection "${collectionName}"`,
        );
      else throw error;
    } finally {
      const seconds = Number(process.hrtime.bigint() - start) / 1_000_000_000;
      this.storageMetricsService?.observeMongoWriteLatency(
        collectionName,
        seconds,
      );
    }
    if (config.indexes.ensureMode === "async") {
      void this.ensureIndexes(collectionName, collection, config).catch(
        (error: unknown) =>
          this.logger.error(
            `Unable to ensure indexes on "${collectionName}"`,
            error,
          ),
      );
    }
  }

  private groupLogsByCollection(
    logs: StoredLog[],
    config: StorageConfig,
  ): Map<string, { resolved: ResolvedLogCollection; logs: StoredLog[] }> {
    const grouped = new Map<
      string,
      { resolved: ResolvedLogCollection; logs: StoredLog[] }
    >();
    for (const log of logs) {
      const rotationDate =
        config.rotation.dateField === "createdAt"
          ? log.createdAt
          : log.receivedAt;
      const resolved = this.collectionResolver.resolve(rotationDate, config);
      const existing = grouped.get(resolved.name);
      if (existing) existing.logs.push(log);
      else grouped.set(resolved.name, { resolved, logs: [log] });
    }
    return grouped;
  }

  private async ensureIndexes(
    collectionName: string,
    collection: Collection<StoredLog>,
    config: StorageConfig,
  ): Promise<void> {
    const cacheKey = `${collectionName}:${JSON.stringify(config.indexes)}`;
    if (this.ensuredIndexes.has(cacheKey)) return;
    if (config.indexes.common) await this.ensureCommonIndexes(collection);
    await this.ensurePayloadIndexes(collection, config.indexes.payload);
    this.ensuredIndexes.add(cacheKey);
    await this.collectionRegistry.markIndexesReady(
      collectionName,
      this.getIndexesVersion(config),
    );
    this.logger.log(`Indexes ensured on collection "${collectionName}"`);
  }

  private async ensureCommonIndexes(
    collection: Collection<StoredLog>,
  ): Promise<void> {
    await collection.createIndex(
      { receivedAt: -1 },
      { name: "idx_receivedAt_desc" },
    );
    await collection.createIndex(
      { createdAt: -1 },
      { name: "idx_createdAt_desc" },
    );
    await collection.createIndex(
      { level: 1, createdAt: -1 },
      { name: "idx_level_createdAt" },
    );
    await collection.createIndex(
      { app: 1, createdAt: -1 },
      { name: "idx_app_createdAt" },
    );
    await collection.createIndex(
      { tenantId: 1, createdAt: -1 },
      { name: "idx_tenantId_createdAt" },
    );
    await collection.createIndex(
      { traceId: 1, createdAt: -1 },
      { name: "idx_traceId_createdAt", sparse: true },
    );
    await collection.createIndex(
      { eventId: 1 },
      { name: "uniq_eventId", unique: true, sparse: true },
    );
  }

  private async ensurePayloadIndexes(
    collection: Collection<StoredLog>,
    payloadFields: string[],
  ): Promise<void> {
    for (const field of payloadFields) {
      const normalizedField = this.normalizePayloadField(field);
      await collection.createIndex(
        { [normalizedField]: 1, createdAt: -1 },
        { name: this.createPayloadIndexName(normalizedField) },
      );
    }
  }
  private normalizePayloadField(field: string): string {
    return field.startsWith("payload.") ? field : `payload.${field}`;
  }
  private createPayloadIndexName(field: string): string {
    return `idx_${field.replace(/\./g, "_")}_createdAt`;
  }
  private getIndexesVersion(config: StorageConfig): number {
    return JSON.stringify(config.indexes)
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  }
  private isOnlyDuplicateKeyBulkError(error: unknown): boolean {
    if (!(error instanceof MongoBulkWriteError)) {
      return false;
    }

    const writeErrors = this.normalizeWriteErrors(error.writeErrors);

    return (
      writeErrors.length > 0 &&
      writeErrors.every((writeError) => writeError.code === 11000)
    );
  }

  private normalizeWriteErrors(writeErrors: unknown): Array<{ code?: number }> {
    if (!writeErrors) {
      return [];
    }

    return Array.isArray(writeErrors)
      ? (writeErrors as Array<{ code?: number }>)
      : [writeErrors as { code?: number }];
  }
}
