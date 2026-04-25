import { Controller, Get } from "@nestjs/common";
import { JetStreamObservabilityService } from "./jetstream-observability.service";
import { QueuePendingResponse } from "./observability.types";
import { StorageMetricsService } from "./storage-metrics.service";

@Controller("storage/queue")
export class QueueObservabilityController {
  constructor(
    private readonly jetStreamObservabilityService: JetStreamObservabilityService,
    private readonly storageMetricsService: StorageMetricsService,
  ) {}
  @Get("pending") async getPending(): Promise<QueuePendingResponse> {
    const response = await this.jetStreamObservabilityService.getQueuePending();
    for (const stream of response.streams)
      this.storageMetricsService.setJetStreamQueue(
        stream.stream,
        stream.consumer,
        {
          pending: stream.pending,
          ackPending: stream.ackPending,
          backlog: stream.backlog,
        },
      );
    return response;
  }
}
