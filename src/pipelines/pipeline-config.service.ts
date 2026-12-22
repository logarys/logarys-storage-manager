import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { UpsertPipelineConfigDto } from "./pipeline-config.dto";
import { PipelineConfig } from "./pipeline-config.types";

@Injectable()
export class PipelineConfigService {
  private readonly collectionName = "pipelines";

  constructor(private readonly mongoDbService: MongoDbService) {}

  private get collection(): Collection<PipelineConfig> {
    return this.mongoDbService.getCollection<PipelineConfig>(
      this.collectionName,
    );
  }

  async list(): Promise<PipelineConfig[]> {
    await this.ensureIndexes();

    return this.collection.find({}).sort({ id: 1 }).toArray();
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

  async patch(
    id: string,
    patch: Partial<UpsertPipelineConfigDto>,
  ): Promise<PipelineConfig> {
    await this.ensureIndexes();
    const existing = await this.getById(id);
    // Console metadata stays in MongoDB. Only the stored runtime fields and
    // the complete incoming patch participate in strict DTO validation.
    const merged = plainToInstance(UpsertPipelineConfigDto, {
      source: existing.source,
      enabled: existing.enabled,
      parser: existing.parser,
      mapping: existing.mapping,
      defaults: existing.defaults,
      publish: existing.publish,
      security: existing.security,
      ...patch,
      id,
    });
    if (
      validateSync(merged, { whitelist: true, forbidNonWhitelisted: true })
        .length
    )
      throw new BadRequestException("Invalid pipeline configuration");

    const updated = await this.collection.updateOne(
      { id, updatedAt: existing.updatedAt },
      { $set: { ...merged, id, updatedAt: new Date() } },
    );
    if (!updated.matchedCount)
      throw new ConflictException("Pipeline changed during update");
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

  private indexes?: Promise<string[]>;

  private async ensureIndexes(): Promise<void> {
    this.indexes ??= this.collection
      .createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { source: 1 }, unique: true },
      ])
      .catch((error) => {
        this.indexes = undefined;
        throw error;
      });
    await this.indexes;
  }
}
