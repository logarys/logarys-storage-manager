import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ObservabilityService } from "./observability.service";

@Controller()
export class ProbesController {
  constructor(private readonly service: ObservabilityService) {}
  @Get("livez") live() {
    return { status: "ok" };
  }
  @Get("readyz") async ready() {
    if (!(await this.service.ready())) throw new ServiceUnavailableException();
    return { status: "ok" };
  }
}
