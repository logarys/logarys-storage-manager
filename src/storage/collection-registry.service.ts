import { Injectable, NotFoundException } from "@nestjs/common";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { LogCollectionMetadata, ResolvedLogCollection } from "./storage.types";

@Injectable()
export class CollectionRegistryService {
  private readonly collectionName = "logarys_storage_collections";
  constructor(private readonly mongoDbService: MongoDbService) {}
  private get collection(): Collection<LogCollectionMetadata> {
    return this.mongoDbService.getCollection<LogCollectionMetadata>(
      this.collectionName,
    );
  }

  async registerCollection(
    resolved: ResolvedLogCollection,
    bounds?: { minEventTime: Date; maxEventTime: Date },
    imported = false,
  ): Promise<LogCollectionMetadata> {
    const now = new Date();
    const result = await this.collection.findOneAndUpdate(
      { _id: resolved.name },
      {
        $setOnInsert: {
          _id: resolved.name,
          name: resolved.name,
          period: resolved.period,
          periodStart: resolved.periodStart,
          periodEnd: resolved.periodEnd,
          status: "active",
          indexesVersion: 0,
          ...(bounds && !imported ? { eventBoundsVersion: 1 as const } : {}),
          createdAt: now,
        },
        $set: { updatedAt: now },
        ...(bounds
          ? {
              $min: { minEventTime: bounds.minEventTime },
              $max: { maxEventTime: bounds.maxEventTime },
            }
          : {}),
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!result)
      throw new Error(`Unable to register collection "${resolved.name}"`);
    return result;
  }
  async markIndexesReady(
    collectionName: string,
    indexesVersion: number,
  ): Promise<void> {
    await this.collection.updateOne(
      { _id: collectionName },
      { $set: { indexesVersion, updatedAt: new Date() } },
    );
  }
  async findAll(): Promise<LogCollectionMetadata[]> {
    return this.collection.find({}).sort({ periodStart: -1 }).toArray();
  }
  async findActive(): Promise<LogCollectionMetadata[]> {
    return this.collection
      .find({ status: "active" })
      .sort({ periodStart: -1 })
      .toArray();
  }
  async findByName(name: string): Promise<LogCollectionMetadata> {
    const metadata = await this.collection.findOne({ _id: name });
    if (!metadata)
      throw new NotFoundException(
        `Collection metadata "${name}" was not found`,
      );
    return metadata;
  }
  async markDropped(name: string): Promise<void> {
    await this.collection.updateOne(
      { _id: name },
      {
        $set: { status: "dropped", updatedAt: new Date() },
        $unset: { retryAt: "", failures: "" },
      },
    );
  }
  async findRetentionCandidates(
    includeWaiting = false,
  ): Promise<LogCollectionMetadata[]> {
    return this.collection
      .find({
        status: { $in: ["active", "closed", "error"] },
        ...(includeWaiting
          ? {}
          : {
              $or: [
                { retryAt: { $exists: false } },
                { retryAt: { $lte: new Date() } },
              ],
            }),
      })
      .sort({ periodStart: 1 })
      .toArray();
  }
  async hasDueRetry(): Promise<boolean> {
    return Boolean(
      await this.collection.findOne(
        {
          status: "error",
          $or: [
            { retryAt: { $exists: false } },
            { retryAt: { $lte: new Date() } },
          ],
        },
        { projection: { _id: 1 } },
      ),
    );
  }
  async markError(name: string, failures = 0): Promise<void> {
    await this.collection.updateOne(
      { _id: name },
      {
        $set: {
          status: "error",
          updatedAt: new Date(),
          retryAt: new Date(Date.now() + 60_000 * Math.min(60, 2 ** failures)),
        },
        $inc: { failures: 1 },
      },
    );
  }
}
