import { Module } from "@nestjs/common";
import { NatsModule } from "../nats/nats.module";
import { ObservabilityModule } from "../observability/observability.module";
import { StorageModule } from "../storage/storage.module";
import { IngestionConfigService } from "./ingestion-config.service";
import { JetStreamConsumerService } from "./jetstream-consumer.service";
import { LogNormalizerService } from "./log-normalizer.service";

@Module({
  imports: [NatsModule, StorageModule, ObservabilityModule],
  providers: [
    IngestionConfigService,
    LogNormalizerService,
    JetStreamConsumerService,
  ],
  exports: [
    IngestionConfigService,
    LogNormalizerService,
    JetStreamConsumerService,
  ],
})
export class IngestionModule {}
