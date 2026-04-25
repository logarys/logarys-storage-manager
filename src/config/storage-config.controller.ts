import { Body, Controller, Get, Post, Put } from "@nestjs/common";
import { StorageConfigService } from "./storage-config.service";
import { StorageConfig } from "./storage-config.types";
import { UpdateStorageConfigDto } from "./storage-config.dto";

@Controller("storage/config")
export class StorageConfigController {
  constructor(private readonly storageConfigService: StorageConfigService) {}
  @Get() async getConfig(): Promise<StorageConfig> {
    return this.storageConfigService.getConfig();
  }
  @Put() async updateConfig(
    @Body() dto: UpdateStorageConfigDto,
  ): Promise<StorageConfig> {
    return this.storageConfigService.updateConfig(dto);
  }
  @Post("reset") async resetConfig(): Promise<StorageConfig> {
    return this.storageConfigService.resetConfig();
  }
}
