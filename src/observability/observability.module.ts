import { ProbesController } from "./probes.controller";
import { Module } from "@nestjs/common";
import { PrometheusModule } from "@willsoto/nestjs-prometheus";
import { StorageConfigService } from "../config/storage-config.service";
import { LockModule } from "../lock/lock.module";
import { MaintenanceRunRegistryService } from "../maintenance/maintenance-run-registry.service";
import { NatsModule } from "../nats/nats.module";
import { CollectionRegistryService } from "../storage/collection-registry.service";
import { JetStreamObservabilityService } from "./jetstream-observability.service";
import { metricsProviders } from "./metrics.providers";
import { MongoDbObservabilityService } from "./mongodb-observability.service";
import { ObservabilityController } from "./observability.controller";
import { ObservabilityService } from "./observability.service";
import { QueueObservabilityController } from "./queue-observability.controller";
import { StorageMetricsService } from "./storage-metrics.service";

@Module({
  imports: [
    PrometheusModule.register({
      path: "/metrics",
      defaultMetrics: {
        enabled: true,
      },
    }),
    LockModule,
    NatsModule,
  ],
  controllers: [
    ProbesController,
    ObservabilityController,
    QueueObservabilityController,
  ],
  providers: [
    StorageConfigService,
    CollectionRegistryService,
    MaintenanceRunRegistryService,

    JetStreamObservabilityService,
    MongoDbObservabilityService,
    ObservabilityService,
    StorageMetricsService,

    ...metricsProviders,
  ],
  exports: [
    StorageMetricsService,
    JetStreamObservabilityService,
    MongoDbObservabilityService,
    ObservabilityService,
  ],
})
export class ObservabilityModule {}
