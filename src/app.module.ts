import { Module } from "@nestjs/common";
import { IndexManagementModule } from "./indexes/index-management.module";
import { IngestionModule } from "./ingestion/ingestion.module";
import { MaintenanceModule } from "./maintenance/maintenance.module";
import { ObservabilityModule } from "./observability/observability.module";
import { StorageModule } from "./storage/storage.module";
import { MongoDbModule } from "./mongodb/mongodb.module";
import { SecurityModule } from "./security/security.module";
import { PipelinesModule } from "./pipelines/pipelines.module";

@Module({
  imports: [
    SecurityModule,
    MongoDbModule,
    StorageModule,
    MaintenanceModule,
    ObservabilityModule,
    IngestionModule,
    IndexManagementModule,
    PipelinesModule,
  ],
})
export class AppModule {}
