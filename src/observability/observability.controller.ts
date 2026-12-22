import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { JetStreamObservabilityService } from "./jetstream-observability.service";
import { MongoDbObservabilityService } from "./mongodb-observability.service";
import {
  MaintenanceObservation,
  MongoDbObservation,
  ObservabilitySummary,
  QueuePendingResponse,
  StorageObservation,
} from "./observability.types";
import { ObservabilityService } from "./observability.service";

@Controller("observability")
export class ObservabilityController {
  constructor(
    private readonly observabilityService: ObservabilityService,
    private readonly jetStreamObservabilityService: JetStreamObservabilityService,
    private readonly mongoDbObservabilityService: MongoDbObservabilityService,
  ) {}
  @Get("health") async health(): Promise<{ status: "ok"; checkedAt: Date }> {
    if (!(await this.observabilityService.ready()))
      throw new ServiceUnavailableException();
    return { status: "ok", checkedAt: new Date() };
  }
  @Get("summary") async summary(): Promise<ObservabilitySummary> {
    return this.observabilityService.getSummary();
  }
  @Get("jetstream") async jetstream(): Promise<QueuePendingResponse> {
    return this.jetStreamObservabilityService.getQueuePending();
  }
  @Get("mongodb") async mongodb(): Promise<MongoDbObservation> {
    return this.mongoDbObservabilityService.getMongoObservation();
  }
  @Get("storage") async storage(): Promise<StorageObservation> {
    return this.observabilityService.getStorageObservation();
  }
  @Get("maintenance") async maintenance(): Promise<MaintenanceObservation> {
    return this.observabilityService.getMaintenanceObservation();
  }
}
