import { Module } from "@nestjs/common";
import { MongoLockService } from "./mongo-lock.service";

@Module({
  providers: [MongoLockService],
  exports: [MongoLockService],
})
export class LockModule {}
