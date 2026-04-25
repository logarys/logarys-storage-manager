import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { IndexDescription } from "mongodb";
import {
  CreateIndexDto,
  DropIndexDto,
  FieldCardinalityDto,
  InspectIndexDto,
} from "./index-management.dto";
import { IndexManagementService } from "./index-management.service";
import {
  CreateIndexResult,
  DropIndexResult,
  FieldCardinalityResult,
  IndexInspectionResult,
} from "./index-management.types";

@Controller("storage/indexes")
export class IndexManagementController {
  constructor(
    private readonly indexManagementService: IndexManagementService,
  ) {}
  @Get(":collection") async listIndexes(
    @Param("collection") collection: string,
  ): Promise<IndexDescription[]> {
    return this.indexManagementService.listIndexes(collection);
  }
  @Post() async createIndex(
    @Body() dto: CreateIndexDto,
  ): Promise<CreateIndexResult> {
    return this.indexManagementService.createIndex(dto);
  }
  @Post("inspect") async inspectIndex(
    @Body() dto: InspectIndexDto,
  ): Promise<IndexInspectionResult> {
    return this.indexManagementService.inspectIndex(dto);
  }
  @Post("cardinality") async getFieldCardinality(
    @Body() dto: FieldCardinalityDto,
  ): Promise<FieldCardinalityResult> {
    return this.indexManagementService.getFieldCardinality(dto);
  }
  @Delete() async dropIndex(
    @Body() dto: DropIndexDto,
  ): Promise<DropIndexResult> {
    return this.indexManagementService.dropIndex(dto);
  }
}
