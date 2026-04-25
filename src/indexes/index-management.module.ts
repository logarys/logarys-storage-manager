import { Module } from "@nestjs/common";
import { IndexManagementController } from "./index-management.controller";
import { IndexManagementService } from "./index-management.service";

@Module({
  controllers: [IndexManagementController],
  providers: [IndexManagementService],
  exports: [IndexManagementService],
})
export class IndexManagementModule {}
