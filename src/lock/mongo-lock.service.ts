import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "crypto";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { AcquiredMongoLock, MongoLock } from "./mongo-lock.types";

@Injectable()
export class MongoLockService implements OnModuleInit {
  private readonly logger = new Logger(MongoLockService.name);
  private readonly collectionName = "logarys_storage_locks";
  private readonly instanceId =
    process.env.INSTANCE_ID ??
    `${process.env.HOSTNAME ?? "storage-manager"}-${randomUUID()}`;
  constructor(private readonly mongoDbService: MongoDbService) {}
  async onModuleInit(): Promise<void> {
    await this.collection.createIndex(
      { expiresAt: 1 },
      { name: "idx_expiresAt" },
    );
    await this.collection.createIndex({ ownerId: 1 }, { name: "idx_ownerId" });
  }
  private get collection(): Collection<MongoLock> {
    return this.mongoDbService.getCollection<MongoLock>(this.collectionName);
  }
  getInstanceId(): string {
    return this.instanceId;
  }
  async acquireLock(
    name: string,
    ttlMs: number,
  ): Promise<AcquiredMongoLock | null> {
    const now = new Date(),
      expiresAt = new Date(now.getTime() + ttlMs);
    const result = await this.collection.findOneAndUpdate(
      {
        _id: name,
        $or: [{ expiresAt: { $lte: now } }, { ownerId: this.instanceId }],
      },
      {
        $set: { ownerId: this.instanceId, expiresAt, updatedAt: now },
        $setOnInsert: { _id: name, createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!result || result.ownerId !== this.instanceId) return null;
    return { name, ownerId: this.instanceId, expiresAt };
  }
  async releaseLock(name: string): Promise<boolean> {
    const result = await this.collection.deleteOne({
      _id: name,
      ownerId: this.instanceId,
    });
    return result.deletedCount === 1;
  }
  async refreshLock(name: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const result = await this.collection.updateOne(
      { _id: name, ownerId: this.instanceId },
      { $set: { expiresAt: new Date(now.getTime() + ttlMs), updatedAt: now } },
    );
    return result.modifiedCount === 1;
  }
  async isLocked(name: string): Promise<boolean> {
    return (
      (await this.collection.findOne({
        _id: name,
        expiresAt: { $gt: new Date() },
      })) !== null
    );
  }
  async listLocks(): Promise<MongoLock[]> {
    return this.collection.find({}).sort({ updatedAt: -1 }).toArray();
  }
  async cleanupExpiredLocks(): Promise<number> {
    const result = await this.collection.deleteMany({
      expiresAt: { $lte: new Date() },
    });
    if (result.deletedCount > 0)
      this.logger.log(`Cleaned ${result.deletedCount} expired lock(s)`);
    return result.deletedCount;
  }
}
