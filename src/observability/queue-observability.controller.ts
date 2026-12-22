import { Controller, Get } from "@nestjs/common";
import { JetStreamObservabilityService } from "./jetstream-observability.service";
import { QueuePendingResponse } from "./observability.types";

@Controller("storage/queue")
export class QueueObservabilityController {
  constructor(
    private readonly jetStreamObservabilityService: JetStreamObservabilityService,
  ) {}
  @Get("pending") async getPending(): Promise<QueuePendingResponse> {
    return this.jetStreamObservabilityService.getQueuePending();
  }
}
