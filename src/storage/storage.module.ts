import { ObservabilityModule } from "../observability/observability.module";
import { Module } from "@nestjs/common";
import { StorageConfigController } from "../config/storage-config.controller";
import { StorageConfigService } from "../config/storage-config.service";
import { CollectionRegistryController } from "./collection-registry.controller";
import { CollectionRegistryService } from "./collection-registry.service";
import { CollectionResolverService } from "./collection-resolver.service";
import { MongoLogWriterService } from "./mongo-log-writer.service";

@Module({
  imports: [ObservabilityModule],
  controllers: [StorageConfigController, CollectionRegistryController],
  providers: [
    StorageConfigService,
    CollectionResolverService,
    CollectionRegistryService,
    MongoLogWriterService,
  ],
  exports: [
    StorageConfigService,
    CollectionResolverService,
    CollectionRegistryService,
    MongoLogWriterService,
  ],
})
export class StorageModule {}
