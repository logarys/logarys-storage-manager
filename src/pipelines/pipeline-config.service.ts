import { Injectable, NotFoundException } from "@nestjs/common";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { UpsertPipelineConfigDto } from "./pipeline-config.dto";
import { PipelineConfig } from "./pipeline-config.types";

@Injectable()
export class PipelineConfigService {
  private readonly collectionName = "pipelines";

  constructor(private readonly mongoDbService: MongoDbService) {}

  private get collection(): Collection<PipelineConfig> {
    return this.mongoDbService.getCollection<PipelineConfig>(this.collectionName);
  }

  async list(): Promise<PipelineConfig[]> {
    await this.ensureIndexes();

    return this.collection
      .find({})
      .sort({ id: 1 })
      .toArray();
  }

  async getById(id: string): Promise<PipelineConfig> {
    await this.ensureIndexes();

    const pipeline = await this.collection.findOne({ id });

    if (!pipeline) {
      throw new NotFoundException(`Pipeline ${id} not found`);
    }

    return pipeline;
  }

  async upsert(dto: UpsertPipelineConfigDto): Promise<PipelineConfig> {
    await this.ensureIndexes();

    const now = new Date();
    const pipeline: PipelineConfig = {
      ...dto,
      security: dto.security ?? { mode: "none" },
      updatedAt: now,
    };

    await this.collection.updateOne(
      { id: dto.id },
      {
        $set: pipeline,
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true },
    );

    return this.getById(dto.id);
  }

  async patch(id: string, patch: Partial<UpsertPipelineConfigDto>): Promise<PipelineConfig> {
    await this.ensureIndexes();
    await this.getById(id);

    await this.collection.updateOne(
      { id },
      {
        $set: {
          ...patch,
          id,
          updatedAt: new Date(),
        },
      },
    );

    return this.getById(id);
  }

  async setEnabled(id: string, enabled: boolean): Promise<PipelineConfig> {
    return this.patch(id, { enabled });
  }

  async delete(id: string): Promise<void> {
    await this.ensureIndexes();

    const result = await this.collection.deleteOne({ id });

    if (result.deletedCount === 0) {
      throw new NotFoundException(`Pipeline ${id} not found`);
    }
  }

  private async ensureIndexes(): Promise<void> {
    await this.collection.createIndex({ id: 1 }, { unique: true });
    await this.collection.createIndex({ source: 1 }, { unique: true });
  }
}
