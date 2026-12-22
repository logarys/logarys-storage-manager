import { Injectable } from "@nestjs/common";
import { MongoDbService } from "../mongodb/mongodb.service";
import { CollectionRegistryService } from "../storage/collection-registry.service";
import { MongoDbObservation } from "./observability.types";

@Injectable()
export class MongoDbObservabilityService {
  constructor(
    private readonly mongoDbService: MongoDbService,
    private readonly collectionRegistryService: CollectionRegistryService,
  ) {}
  async ping(): Promise<boolean> {
    const result = await this.mongoDbService
      .getDb()
      .command({ ping: 1 }, { signal: AbortSignal.timeout(1500) });
    return result.ok === 1;
  }
  async getMongoObservation(): Promise<MongoDbObservation> {
    const db = this.mongoDbService.getDb();
    const registeredCollections =
      await this.collectionRegistryService.findAll();
    const activeCollections = registeredCollections.filter(
      (collection) => collection.status === "active",
    );
    const physicalCollections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    const stats = await db.stats();
    return {
      connected: true,
      database: db.databaseName,
      collections: {
        totalRegistered: registeredCollections.length,
        activeRegistered: activeCollections.length,
        physicalCollections: physicalCollections.length,
      },
      storageSize: stats.storageSize,
      dataSize: stats.dataSize,
      indexSize: stats.indexSize,
      checkedAt: new Date(),
    };
  }
}
