import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { UpsertPipelineConfigDto } from "./pipeline-config.dto";
import { PipelineConfigService } from "./pipeline-config.service";
import { PipelineConfig } from "./pipeline-config.types";

@Controller()
export class PipelineConfigController {
  constructor(private readonly pipelineConfigService: PipelineConfigService) {}

  @Get(["pipelines", "configs/pipelines"])
  async list(): Promise<PipelineConfig[]> {
    return this.pipelineConfigService.list();
  }

  @Get(["pipelines/:id", "configs/pipelines/:id"])
  async getOne(@Param("id") id: string): Promise<PipelineConfig> {
    return this.pipelineConfigService.getById(id);
  }

  @Post(["pipelines", "configs/pipelines"])
  async create(@Body() dto: UpsertPipelineConfigDto): Promise<PipelineConfig> {
    return this.pipelineConfigService.upsert(dto);
  }

  @Put(["pipelines/:id", "configs/pipelines/:id"])
  async update(
    @Param("id") id: string,
    @Body() dto: UpsertPipelineConfigDto,
  ): Promise<PipelineConfig> {
    return this.pipelineConfigService.upsert({ ...dto, id });
  }

  @Patch(["pipelines/:id", "configs/pipelines/:id"])
  async patch(
    @Param("id") id: string,
    @Body() dto: Partial<UpsertPipelineConfigDto>,
  ): Promise<PipelineConfig> {
    return this.pipelineConfigService.patch(id, dto);
  }

  @Post(["pipelines/:id/enable", "configs/pipelines/:id/enable"])
  async enable(@Param("id") id: string): Promise<PipelineConfig> {
    return this.pipelineConfigService.setEnabled(id, true);
  }

  @Post(["pipelines/:id/disable", "configs/pipelines/:id/disable"])
  async disable(@Param("id") id: string): Promise<PipelineConfig> {
    return this.pipelineConfigService.setEnabled(id, false);
  }

  @Delete(["pipelines/:id", "configs/pipelines/:id"])
  async delete(@Param("id") id: string): Promise<{ deleted: true }> {
    await this.pipelineConfigService.delete(id);
    return { deleted: true };
  }
}
