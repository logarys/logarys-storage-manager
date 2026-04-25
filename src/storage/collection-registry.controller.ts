import { Controller, Get, Param, Query } from "@nestjs/common";
import { CollectionRegistryService } from "./collection-registry.service";
import { LogCollectionMetadata } from "./storage.types";

@Controller("storage/collections")
export class CollectionRegistryController {
  constructor(
    private readonly collectionRegistryService: CollectionRegistryService,
  ) {}
  @Get() async findAll(
    @Query("status") status?: string,
  ): Promise<LogCollectionMetadata[]> {
    return status === "active"
      ? this.collectionRegistryService.findActive()
      : this.collectionRegistryService.findAll();
  }
  @Get(":name") async findByName(
    @Param("name") name: string,
  ): Promise<LogCollectionMetadata> {
    return this.collectionRegistryService.findByName(name);
  }
}
