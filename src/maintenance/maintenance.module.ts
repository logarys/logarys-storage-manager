import { StorageModule } from "../storage/storage.module";
import { ObservabilityModule } from "../observability/observability.module";
import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { LockModule } from "../lock/lock.module";
import { MaintenanceController } from "./maintenance.controller";
import { MaintenanceRunRegistryService } from "./maintenance-run-registry.service";
import { MaintenanceSchedulerService } from "./maintenance-scheduler.service";
import { RetentionService } from "./retention.service";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    LockModule,
    StorageModule,
    ObservabilityModule,
  ],
  controllers: [MaintenanceController],
  providers: [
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
