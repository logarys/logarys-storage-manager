import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { StorageConfigService } from "../config/storage-config.service";
import { LockModule } from "../lock/lock.module";
import { CollectionRegistryService } from "../storage/collection-registry.service";
import { MaintenanceController } from "./maintenance.controller";
import { MaintenanceRunRegistryService } from "./maintenance-run-registry.service";
import { MaintenanceSchedulerService } from "./maintenance-scheduler.service";
import { RetentionService } from "./retention.service";

@Module({
  imports: [ScheduleModule.forRoot(), LockModule],
  controllers: [MaintenanceController],
  providers: [
    StorageConfigService,
    CollectionRegistryService,
    RetentionService,
    MaintenanceRunRegistryService,
    MaintenanceSchedulerService,
  ],
  exports: [
    RetentionService,
    MaintenanceRunRegistryService,
    MaintenanceSchedulerService,
  ],
})
export class MaintenanceModule {}
