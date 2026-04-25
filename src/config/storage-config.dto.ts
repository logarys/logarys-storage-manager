import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from "class-validator";
import {
  IndexEnsureMode,
  RotationDateField,
  RotationPeriod,
} from "./storage-config.types";

export class UpdateStorageMongoWriteConcernDto {
  @IsOptional() @IsIn([1, "majority"]) w?: number | "majority";
}
export class UpdateStorageMongoDto {
  @IsOptional() @IsString() @IsNotEmpty() database?: string;
  @IsOptional() @IsString() @IsNotEmpty() collectionPrefix?: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageMongoWriteConcernDto)
  writeConcern?: UpdateStorageMongoWriteConcernDto;
}
export class UpdateStorageRotationDto {
  @IsOptional()
  @IsIn(["hourly", "daily", "weekly", "monthly"])
  period?: RotationPeriod;
  @IsOptional()
  @IsIn(["createdAt", "receivedAt"])
  dateField?: RotationDateField;
}
export class UpdateStorageRetentionDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsInt() @Min(1) retentionDays?: number;
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true })
  runAt?: string[];
  @IsOptional() @IsString() @IsNotEmpty() timezone?: string;
}
export class UpdateStorageIndexesDto {
  @IsOptional() @IsBoolean() common?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) payload?: string[];
  @IsOptional()
  @IsIn(["sync", "async", "disabled"])
  ensureMode?: IndexEnsureMode;
}
export class UpdateStorageMaintenanceDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsInt() @Min(1000) leaderLockTtlMs?: number;
}
export class UpdateStorageConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageMongoDto)
  mongodb?: UpdateStorageMongoDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageRotationDto)
  rotation?: UpdateStorageRotationDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageRetentionDto)
  retention?: UpdateStorageRetentionDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageIndexesDto)
  indexes?: UpdateStorageIndexesDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateStorageMaintenanceDto)
  maintenance?: UpdateStorageMaintenanceDto;
}
