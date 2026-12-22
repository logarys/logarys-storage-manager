import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "crypto";
import { Collection, MongoServerError } from "mongodb";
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
    const ownerId = this.instanceId + ":" + randomUUID();
    try {
      const result = await this.collection.findOneAndUpdate(
        { _id: name, expiresAt: { $lte: now } },
        {
          $set: { ownerId, expiresAt, updatedAt: now },
          $setOnInsert: { createdAt: now },
        },
        {
          upsert: true,
          returnDocument: "after",
          writeConcern: { w: "majority" },
        },
      );
      return result?.ownerId === ownerId ? { name, ownerId, expiresAt } : null;
    } catch (error) {
      // A competing holder prevents the upsert from claiming this _id.
      if (error instanceof MongoServerError && error.code === 11000)
        return null;
      throw error;
    }
  }
  async releaseLock(lock: AcquiredMongoLock): Promise<boolean> {
    const result = await this.collection.deleteOne(
      { _id: lock.name, ownerId: lock.ownerId },
      { writeConcern: { w: "majority" } },
    );
    return result.deletedCount === 1;
  }
  async refreshLock(lock: AcquiredMongoLock, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const result = await this.collection.updateOne(
      { _id: lock.name, ownerId: lock.ownerId, expiresAt: { $gt: now } },
      { $set: { expiresAt: new Date(now.getTime() + ttlMs), updatedAt: now } },
      { writeConcern: { w: "majority" } },
    );
    return result.matchedCount === 1;
  }
  async withLock<T>(
    name: string,
    ttlMs: number,
    task: (assertLease: () => Promise<void>) => Promise<T>,
  ): Promise<T | null> {
    const lock = await this.acquireLock(name, ttlMs);
    if (!lock) return null;
    let lost = false;
    let pending: Promise<boolean> | undefined;
    const renew = async () => {
      if (lost) return false;
      pending ??= this.refreshLock(lock, ttlMs)
        .catch(() => false)
        .finally(() => {
          pending = undefined;
        });
      if (!(await pending)) lost = true;
      return !lost;
    };
    const timer = setInterval(
      () => void renew(),
      Math.max(100, Math.floor(ttlMs / 3)),
    );
    try {
      return await task(async () => {
        if (!(await renew())) throw new Error("Maintenance lease lost");
      });
    } finally {
      clearInterval(timer);
      await this.releaseLock(lock);
    }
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
