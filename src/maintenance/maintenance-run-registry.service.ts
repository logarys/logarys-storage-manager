import { Injectable } from "@nestjs/common";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { MaintenanceRunMetadata } from "./maintenance.types";

@Injectable()
export class MaintenanceRunRegistryService {
  private readonly collectionName = "logarys_storage_maintenance_runs";
  constructor(private readonly mongoDbService: MongoDbService) {}
  private get collection(): Collection<MaintenanceRunMetadata> {
    return this.mongoDbService.getCollection<MaintenanceRunMetadata>(
      this.collectionName,
    );
  }
  async saveRun(run: MaintenanceRunMetadata): Promise<void> {
    await this.collection.insertOne(run);
  }
  async findLastRun(
    type: MaintenanceRunMetadata["type"],
  ): Promise<MaintenanceRunMetadata | null> {
    return this.collection.findOne({ type }, { sort: { startedAt: -1 } });
  }
  async findLastRuns(limit = 20): Promise<MaintenanceRunMetadata[]> {
    return this.collection
      .find({})
      .sort({ startedAt: -1 })
      .limit(limit)
      .toArray();
  }
}
