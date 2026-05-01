import { Module } from "@nestjs/common";
import { MongoDbModule } from "../mongodb/mongodb.module";
import { PipelineConfigController } from "./pipeline-config.controller";
import { PipelineConfigService } from "./pipeline-config.service";

@Module({
  imports: [MongoDbModule],
  controllers: [PipelineConfigController],
  providers: [PipelineConfigService],
  exports: [PipelineConfigService],
})
export class PipelinesModule {}
