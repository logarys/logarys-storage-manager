import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Collection,
  CreateIndexesOptions,
  Document,
  IndexDescription,
  IndexDirection,
  IndexSpecification,
} from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import {
  CreateIndexDto,
  DropIndexDto,
  FieldCardinalityDto,
  InspectIndexDto,
} from "./index-management.dto";
import {
  CreateIndexResult,
  DropIndexResult,
  FieldCardinalityResult,
  IndexInspectionResult,
} from "./index-management.types";

@Injectable()
export class IndexManagementService {
  constructor(private readonly mongoDbService: MongoDbService) {}

  async listIndexes(collectionName: string): Promise<IndexDescription[]> {
    await this.ensureCollectionExists(collectionName);
    return this.getCollection(collectionName).listIndexes().toArray();
  }

  async createIndex(dto: CreateIndexDto): Promise<CreateIndexResult> {
    await this.ensureCollectionExists(dto.collection);

    const collection = this.getCollection(dto.collection);
    const keys = this.buildIndexKeys(dto.fields);

    const existing = await this.inspectIndex({
      collection: dto.collection,
      name: dto.name,
      fields: dto.fields,
    });

    if (existing.exists && dto.name) {
      return {
        collection: dto.collection,
        indexName: dto.name,
        created: false,
      };
    }

    if (existing.exists && existing.index?.name) {
      return {
        collection: dto.collection,
        indexName: String(existing.index.name),
        created: false,
      };
    }

    const options: CreateIndexesOptions = {
      name: dto.name ?? this.generateIndexName(dto.fields),
      unique: dto.unique,
      sparse: dto.sparse,
      background: dto.background ?? true,
    };

    const indexName = await collection.createIndex(keys, options);

    return {
      collection: dto.collection,
      indexName,
      created: true,
    };
  }

  async dropIndex(dto: DropIndexDto): Promise<DropIndexResult> {
    await this.ensureCollectionExists(dto.collection);

    if (
      dto.indexName === "_id_" ||
      dto.indexName === "uniq_eventId" ||
      dto.indexName === "*"
    ) {
      throw new BadRequestException("Cannot drop required MongoDB indexes");
    }

    const inspection = await this.inspectIndex({
      collection: dto.collection,
      name: dto.indexName,
    });

    if (!inspection.exists) {
      throw new NotFoundException(
        `Index "${dto.indexName}" does not exist on collection "${dto.collection}"`,
      );
    }

    await this.getCollection(dto.collection).dropIndex(dto.indexName);

    return {
      collection: dto.collection,
      indexName: dto.indexName,
      dropped: true,
    };
  }

  async inspectIndex(dto: InspectIndexDto): Promise<IndexInspectionResult> {
    if (!dto.name && (!dto.fields || dto.fields.length === 0)) {
      throw new BadRequestException("Either name or fields must be provided");
    }

    await this.ensureCollectionExists(dto.collection);

    const indexes = await this.listIndexes(dto.collection);

    if (dto.name) {
      const foundByName = indexes.find((index) => index.name === dto.name);

      if (foundByName) {
        return {
          exists: true,
          matchedBy: "name",
          index: foundByName as unknown as Record<string, unknown>,
        };
      }
    }

    if (dto.fields && dto.fields.length > 0) {
      const expectedKeys = this.buildIndexKeys(dto.fields);

      const foundByKey = indexes.find((index) => {
        return this.indexKeysEqual(
          index.key as Record<string, IndexDirection>,
          expectedKeys,
        );
      });

      if (foundByKey) {
        return {
          exists: true,
          matchedBy: "key",
          index: foundByKey as unknown as Record<string, unknown>,
        };
      }
    }

    return {
      exists: false,
    };
  }

  async getFieldCardinality(
    dto: FieldCardinalityDto,
  ): Promise<FieldCardinalityResult> {
    await this.ensureCollectionExists(dto.collection);

    if (dto.exact === false && !dto.sampleSize) {
      throw new BadRequestException(
        "When exact is false, sampleSize must be provided",
      );
    }

    const startedAt = Date.now();
    const collection = this.getCollection(dto.collection);
    const totalDocuments = await collection.estimatedDocumentCount();

    if (dto.exact === false) {
      return this.getSampledFieldCardinality(dto, totalDocuments, startedAt);
    }

    const matchStage = this.buildFieldExistsMatch(
      dto.field,
      dto.includeNull ?? false,
    );

    const aggregation = await collection
      .aggregate<{ cardinality: number }>(
        [
          { $match: matchStage },
          { $group: { _id: `$${dto.field}` } },
          { $count: "cardinality" },
        ],
        {
          allowDiskUse: true,
          maxTimeMS: dto.maxTimeMs ?? 60_000,
        },
      )
      .toArray();

    const documentsWithField = await collection.countDocuments(matchStage, {
      maxTimeMS: dto.maxTimeMs ?? 60_000,
    });

    return {
      collection: dto.collection,
      field: dto.field,
      exact: true,
      cardinality: aggregation[0]?.cardinality ?? 0,
      documentsWithField,
      totalDocuments,
      durationMs: Date.now() - startedAt,
    };
  }

  private async getSampledFieldCardinality(
    dto: FieldCardinalityDto,
    totalDocuments: number,
    startedAt: number,
  ): Promise<FieldCardinalityResult> {
    const collection = this.getCollection(dto.collection);
    const sampleSize = dto.sampleSize ?? 10_000;
    const matchStage = this.buildFieldExistsMatch(
      dto.field,
      dto.includeNull ?? false,
    );

    const aggregation = await collection
      .aggregate<{ cardinality: number }>(
        [
          { $match: matchStage },
          { $sample: { size: sampleSize } },
          { $group: { _id: `$${dto.field}` } },
          { $count: "cardinality" },
        ],
        {
          allowDiskUse: true,
          maxTimeMS: dto.maxTimeMs ?? 60_000,
        },
      )
      .toArray();

    return {
      collection: dto.collection,
      field: dto.field,
      exact: false,
      cardinality: aggregation[0]?.cardinality ?? 0,
      totalDocuments,
      sampleSize,
      durationMs: Date.now() - startedAt,
    };
  }

  private buildFieldExistsMatch(
    field: string,
    includeNull: boolean,
  ): Record<string, unknown> {
    return includeNull
      ? { [field]: { $exists: true } }
      : { [field]: { $exists: true, $ne: null } };
  }

  private buildIndexKeys(
    fields: { field: string; direction: IndexDirection }[],
  ): IndexSpecification {
    const keys: Record<string, IndexDirection> = {};

    for (const field of fields) {
      if (field.field.startsWith("$") || field.field.includes("..")) {
        throw new BadRequestException(`Invalid index field "${field.field}"`);
      }

      keys[field.field] = field.direction;
    }

    return keys;
  }

  private generateIndexName(
    fields: { field: string; direction: string | number }[],
  ): string {
    return fields
      .map((field) => `${field.field.replace(/\./g, "_")}_${field.direction}`)
      .join("_");
  }

  private indexKeysEqual(
    current: Record<string, IndexDirection>,
    expected: IndexSpecification,
  ): boolean {
    const expectedRecord = expected as Record<string, IndexDirection>;
    const currentEntries = Object.entries(current);
    const expectedEntries = Object.entries(expectedRecord);

    if (currentEntries.length !== expectedEntries.length) {
      return false;
    }

    return currentEntries.every(([key, value], index) => {
      return (
        key === expectedEntries[index][0] &&
        String(value) === String(expectedEntries[index][1])
      );
    });
  }

  private async ensureCollectionExists(collectionName: string): Promise<void> {
    if (!(await this.collectionExists(collectionName))) {
      throw new NotFoundException(
        `Collection "${collectionName}" does not exist`,
      );
    }
  }

  private async collectionExists(collectionName: string): Promise<boolean> {
    const collections = await this.mongoDbService
      .getDb()
      .listCollections({ name: collectionName }, { nameOnly: true })
      .toArray();

    return collections.length > 0;
  }

  private getCollection(collectionName: string): Collection<Document> {
    return this.mongoDbService.getCollection<Document>(collectionName);
  }
}
