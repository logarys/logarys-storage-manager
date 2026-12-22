import { Injectable } from "@nestjs/common";
import { Collection } from "mongodb";
import { MongoDbService } from "../mongodb/mongodb.service";
import { UpdateStorageConfigDto } from "./storage-config.dto";
import { DEFAULT_STORAGE_CONFIG, StorageConfig } from "./storage-config.types";

@Injectable()
export class StorageConfigService {
  private readonly collectionName = "logarys_storage_config";

  constructor(private readonly mongoDbService: MongoDbService) {}

  private get collection(): Collection<StorageConfig> {
    return this.mongoDbService.getCollection<StorageConfig>(
      this.collectionName,
    );
  }

  async getConfig(): Promise<StorageConfig> {
    const existing = await this.collection.findOne({
      _id: "default",
    });

    if (existing) {
      return this.normalizeConfig(existing);
    }

    return this.createDefaultConfig();
  }

  async updateConfig(dto: UpdateStorageConfigDto): Promise<StorageConfig> {
    const current = await this.getConfig();
    const now = new Date();

    const mongodbPatch = this.withoutUndefined(dto.mongodb);
    const writeConcernPatch = this.withoutUndefined(dto.mongodb?.writeConcern);
    const rotationPatch = this.withoutUndefined(dto.rotation);
    const retentionPatch = this.withoutUndefined(dto.retention);
    const indexesPatch = this.withoutUndefined(dto.indexes);
    const maintenancePatch = this.withoutUndefined(dto.maintenance);

    const merged: StorageConfig = {
      ...current,

      mongodb: {
        ...DEFAULT_STORAGE_CONFIG.mongodb,
        ...current.mongodb,
        ...mongodbPatch,
        writeConcern: {
          ...DEFAULT_STORAGE_CONFIG.mongodb.writeConcern,
          ...current.mongodb?.writeConcern,
          ...writeConcernPatch,
        },
      },

      rotation: {
        ...DEFAULT_STORAGE_CONFIG.rotation,
        ...current.rotation,
        ...rotationPatch,
      },

      retention: {
        ...DEFAULT_STORAGE_CONFIG.retention,
        ...current.retention,
        ...retentionPatch,
      },

      indexes: {
        ...DEFAULT_STORAGE_CONFIG.indexes,
        ...current.indexes,
        ...indexesPatch,
      },

      maintenance: {
        ...DEFAULT_STORAGE_CONFIG.maintenance,
        ...current.maintenance,
        ...maintenancePatch,
      },

      updatedAt: now,
    };

    await this.collection.replaceOne(
      {
        _id: "default",
      },
      merged,
      {
        upsert: true,
      },
    );

    return merged;
  }

  async resetConfig(): Promise<StorageConfig> {
    const now = new Date();

    const config: StorageConfig = {
      ...DEFAULT_STORAGE_CONFIG,
      mongodb: {
        ...DEFAULT_STORAGE_CONFIG.mongodb,
        writeConcern: {
          ...DEFAULT_STORAGE_CONFIG.mongodb.writeConcern,
        },
      },
      rotation: {
        ...DEFAULT_STORAGE_CONFIG.rotation,
      },
      retention: {
        ...DEFAULT_STORAGE_CONFIG.retention,
        runAt: [...DEFAULT_STORAGE_CONFIG.retention.runAt],
      },
      indexes: {
        ...DEFAULT_STORAGE_CONFIG.indexes,
        payload: [...DEFAULT_STORAGE_CONFIG.indexes.payload],
      },
      maintenance: {
        ...DEFAULT_STORAGE_CONFIG.maintenance,
      },
      createdAt: now,
      updatedAt: now,
    };

    await this.collection.replaceOne(
      {
        _id: "default",
      },
      config,
      {
        upsert: true,
      },
    );

    return config;
  }

  private async createDefaultConfig(): Promise<StorageConfig> {
    const now = new Date();

    const config: StorageConfig = {
      ...DEFAULT_STORAGE_CONFIG,
      mongodb: {
        ...DEFAULT_STORAGE_CONFIG.mongodb,
        writeConcern: {
          ...DEFAULT_STORAGE_CONFIG.mongodb.writeConcern,
        },
      },
      rotation: {
        ...DEFAULT_STORAGE_CONFIG.rotation,
      },
      retention: {
        ...DEFAULT_STORAGE_CONFIG.retention,
        runAt: [...DEFAULT_STORAGE_CONFIG.retention.runAt],
      },
      indexes: {
        ...DEFAULT_STORAGE_CONFIG.indexes,
        payload: [...DEFAULT_STORAGE_CONFIG.indexes.payload],
      },
      maintenance: {
        ...DEFAULT_STORAGE_CONFIG.maintenance,
      },
      createdAt: now,
      updatedAt: now,
    };

    const stored = await this.collection.findOneAndUpdate(
      { _id: "default" },
      { $setOnInsert: config },
      { upsert: true, returnDocument: "after" },
    );
    if (!stored) throw new Error("Cannot initialize storage configuration");
    return this.normalizeConfig(stored);
  }

  private normalizeConfig(config: StorageConfig): StorageConfig {
    return {
      ...config,

      mongodb: {
        ...DEFAULT_STORAGE_CONFIG.mongodb,
        ...this.withoutUndefined(config.mongodb),
        writeConcern: {
          ...DEFAULT_STORAGE_CONFIG.mongodb.writeConcern,
          ...this.withoutUndefined(config.mongodb?.writeConcern),
        },
      },

      rotation: {
        ...DEFAULT_STORAGE_CONFIG.rotation,
        ...this.withoutUndefined(config.rotation),
      },

      retention: {
        ...DEFAULT_STORAGE_CONFIG.retention,
        ...this.withoutUndefined(config.retention),
      },

      indexes: {
        ...DEFAULT_STORAGE_CONFIG.indexes,
        ...this.withoutUndefined(config.indexes),
      },

      maintenance: {
        ...DEFAULT_STORAGE_CONFIG.maintenance,
        ...this.withoutUndefined(config.maintenance),
      },
    };
  }

  private withoutUndefined<T extends object>(
    value: T | null | undefined,
  ): Partial<T> {
    if (!value) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(value).filter(([, entryValue]) => {
        return entryValue !== undefined;
      }),
    ) as Partial<T>;
  }
}
