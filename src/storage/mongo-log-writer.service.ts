import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { Collection, MongoBulkWriteError } from "mongodb";
import { createHash } from "node:crypto";
import { StorageConfigService } from "../config/storage-config.service";
import { StorageConfig } from "../config/storage-config.types";
import { MongoDbService } from "../mongodb/mongodb.service";
import { StorageMetricsService } from "../observability/storage-metrics.service";
import { CollectionRegistryService } from "./collection-registry.service";
import { CollectionResolverService } from "./collection-resolver.service";
import { EventRoutes } from "./event-routes";
import { ResolvedLogCollection, StoredLog } from "./storage.types";

type RejectionReason =
  "identity_conflict" | "unique_constraint" | "expired_partition";
interface Rejection {
  _id: string;
  log?: StoredLog;
  reason: RejectionReason | "malformed";
  stream?: string;
  sequence?: number;
  expiresAt: Date;
}

@Injectable()
export class MongoLogWriterService implements OnModuleInit {
  private readonly logger = new Logger(MongoLogWriterService.name);
  private readonly ensuredIndexes = new Set<string>();
  private readonly identityIndexes = new Set<string>();
  private readonly pendingIndexes = new Map<string, Promise<void>>();
  private readonly routes: EventRoutes;

  constructor(
    private readonly mongoDbService: MongoDbService,
    private readonly configService: StorageConfigService,
    collectionResolver: CollectionResolverService,
    private readonly collectionRegistry: CollectionRegistryService,
    private readonly storageMetricsService: StorageMetricsService,
  ) {
    // Defer all database access until MongoDbService is initialized.
    this.routes = new EventRoutes(mongoDbService, collectionResolver);
  }

  private get quarantine(): Collection<Rejection> {
    return this.mongoDbService.getCollection<Rejection>(
      "logarys_storage_rejections",
    );
  }

  async onModuleInit(): Promise<void> {
    await this.routes.setup();
    await this.quarantine.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    );
  }

  async write(logs: StoredLog[]): Promise<Set<StoredLog>> {
    const rejected = new Set<StoredLog>();
    if (!logs.length) return rejected;
    const config = await this.configService.getConfig();
    if (
      config.mongodb.writeConcern.w !== "majority" &&
      config.mongodb.writeConcern.w !== 1
    )
      throw new Error("Storage requires acknowledged writes");
    const groups = await this.routes.group(logs, config);
    for (const { resolved, logs: batch } of groups.values()) {
      await this.writeCollectionBatch(resolved, batch, config, rejected);
    }
    return rejected;
  }

  async recordMalformed(stream: string, sequence: number, data: Uint8Array) {
    // Invalid raw data may contain unredacted secrets. Retain the delivery
    // reference, not the payload, so operators can inspect the protected stream.
    const _id = createHash("sha256")
      .update(JSON.stringify([stream, sequence]))
      .update(data)
      .digest("hex");
    const config = await this.configService.getConfig();
    const expiresAt = new Date(
      Date.now() + config.retention.retentionDays * 86400000,
    );
    await this.quarantine.updateOne(
      { _id },
      { $setOnInsert: { stream, sequence, expiresAt, reason: "malformed" } },
      { upsert: true, writeConcern: { w: "majority" } },
    );
    this.storageMetricsService.incrementRejected("malformed");
  }

  private async reject(
    log: StoredLog,
    reason: RejectionReason,
    config: StorageConfig,
    rejected: Set<StoredLog>,
  ) {
    const _id = createHash("sha256")
      .update(JSON.stringify([log.eventId, log.eventFingerprint]))
      .digest("hex");
    const expiresAt = new Date(
      Date.now() + config.retention.retentionDays * 86400000,
    );
    await this.quarantine.updateOne(
      { _id },
      { $setOnInsert: { _id, log, reason, expiresAt } },
      { upsert: true, writeConcern: config.mongodb.writeConcern },
    );
    this.storageMetricsService.incrementRejected(reason);
    rejected.add(log);
  }

  private async writeCollectionBatch(
    resolved: ResolvedLogCollection,
    logs: StoredLog[],
    config: StorageConfig,
    rejected: Set<StoredLog>,
  ): Promise<void> {
    const collectionName = resolved.name;
    const collection =
      this.mongoDbService.getCollection<StoredLog>(collectionName);
    // Existing unregistered partitions may contain older timestamps beyond the
    // incoming range. Keep their bounds unknown until a complete backfill.
    const firstWrite = !this.identityIndexes.has(collectionName);
    const imported =
      firstWrite && (await collection.findOne({}, { projection: { _id: 1 } }));
    const eventTimes = logs.map((log) => log.createdAt.getTime());
    const metadata = await this.collectionRegistry.registerCollection(
      resolved,
      {
        minEventTime: new Date(Math.min(...eventTimes)),
        maxEventTime: new Date(Math.max(...eventTimes)),
      },
      Boolean(imported),
    );
    if (
      metadata.status === "dropped" ||
      (config.retention.enabled &&
        resolved.periodEnd.getTime() <
          Date.now() - config.retention.retentionDays * 86400000)
    ) {
      for (const log of logs)
        await this.reject(log, "expired_partition", config, rejected);
      return;
    }
    // The uniqueness constraint is part of the write protocol, never an async optimization.
    if (firstWrite) {
      await this.ensureIdentityIndex(collection);
      this.identityIndexes.add(collectionName);
    }
    if (config.indexes.ensureMode === "sync")
      await this.ensureIndexes(collectionName, collection, config);
    const start = process.hrtime.bigint();
    try {
      const result = await collection.insertMany(logs, {
        ordered: false,
        writeConcern: config.mongodb.writeConcern,
      });
      if (!result.acknowledged || result.insertedCount !== logs.length)
        throw new Error("Unconfirmed MongoDB batch");
      this.storageMetricsService.incrementInsertedDocuments(
        collectionName,
        result.insertedCount,
      );
    } catch (error) {
      if (
        !(error instanceof MongoBulkWriteError) ||
        error.result.getWriteConcernError()
      ) {
        this.storageMetricsService.incrementMongoInsertErrors(collectionName);
        throw error;
      }
      const errors = Array.isArray(error.writeErrors)
        ? error.writeErrors
        : [error.writeErrors];
      if (
        !errors.length ||
        errors.length + error.result.insertedCount !== logs.length ||
        errors.some((e) => e.code !== 11000 || !logs[e.index])
      ) {
        this.storageMetricsService.incrementMongoInsertErrors(collectionName);
        throw error;
      }
      this.storageMetricsService.incrementInsertedDocuments(
        collectionName,
        error.result.insertedCount,
      );
      // A duplicate key may be a requestId or another user-defined unique field.
      // Verify the identity AND fingerprint against durable data before ACK.
      const ids = errors.map((e) => logs[e.index].eventId);
      const existing = await collection
        .find(
          { eventId: { $in: ids } },
          {
            projection: { eventId: 1, eventFingerprint: 1 },
            readConcern: { level: "majority" },
          },
        )
        .toArray();
      const byId = new Map(
        existing.map((doc) => [doc.eventId, doc.eventFingerprint]),
      );
      for (const e of errors) {
        const log = logs[e.index];
        if (
          byId.get(log.eventId) === log.eventFingerprint &&
          log.eventFingerprint
        ) {
          this.storageMetricsService.incrementReplayed();
          continue;
        }
        // If a concurrent first write is still committing, request redelivery.
        if (!byId.has(log.eventId) && e.errmsg?.includes("uniq_eventId"))
          throw error;
        this.storageMetricsService.incrementMongoInsertErrors(collectionName);
        await this.reject(
          log,
          byId.has(log.eventId) ? "identity_conflict" : "unique_constraint",
          config,
          rejected,
        );
      }
    } finally {
      this.storageMetricsService.observeMongoWriteLatency(
        collectionName,
        Number(process.hrtime.bigint() - start) / 1e9,
      );
    }
    if (
      config.indexes.ensureMode === "async" &&
      !this.pendingIndexes.has(collectionName)
    ) {
      const task = this.ensureIndexes(collectionName, collection, config)
        .catch(() => this.logger.error("Unable to ensure storage indexes"))
        .finally(() => this.pendingIndexes.delete(collectionName));
      this.pendingIndexes.set(collectionName, task);
    }
  }

  async reindex(
    assertLease: () => Promise<void>,
  ): Promise<{ indexed: string[] }> {
    const config = await this.configService.getConfig();
    const indexed: string[] = [];
    const existing = new Set(
      (
        await this.mongoDbService
          .getDb()
          .listCollections({}, { nameOnly: true })
          .toArray()
      ).map((c) => c.name),
    );
    for (const { name } of await this.collectionRegistry.findActive()) {
      if (!existing.has(name)) continue;
      await assertLease();
      const collection = this.mongoDbService.getCollection<StoredLog>(name);
      await this.ensureIdentityIndex(collection);
      await this.ensureIndexes(name, collection, config, true);
      indexed.push(name);
    }
    return { indexed };
  }

  private async ensureIdentityIndex(collection: Collection<StoredLog>) {
    await collection.createIndex(
      { eventId: 1 },
      { name: "uniq_eventId", unique: true, sparse: true },
    );
  }
  private async ensureIndexes(
    collectionName: string,
    collection: Collection<StoredLog>,
    config: StorageConfig,
    force = false,
  ): Promise<void> {
    const cacheKey = `${collectionName}:${JSON.stringify(config.indexes)}`;
    if (!force && this.ensuredIndexes.has(cacheKey)) return;
    if (config.indexes.common) await this.ensureCommonIndexes(collection);
    await this.ensurePayloadIndexes(collection, config.indexes.payload);

    await this.collectionRegistry.markIndexesReady(
      collectionName,
      this.getIndexesVersion(config),
    );
    this.ensuredIndexes.add(cacheKey);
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
      { "payload.normalizedLog.timestamp": -1, receivedAt: -1, _id: -1 },
      { name: "idx_normalized_time_received_id" },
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
}
