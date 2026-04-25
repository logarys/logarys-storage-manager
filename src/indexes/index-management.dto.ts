import { Type } from "class-transformer";
import {
  ArrayMinSize,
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
import { IndexDirection } from "mongodb";

export class IndexFieldDto {
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_.]+$/) field!: string;
  @IsIn([1, -1, "text", "hashed"]) direction!: IndexDirection;
}
export class CreateIndexDto {
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_]+$/) collection!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => IndexFieldDto)
  fields!: IndexFieldDto[];
  @IsOptional() @IsString() @IsNotEmpty() name?: string;
  @IsOptional() @IsBoolean() unique?: boolean;
  @IsOptional() @IsBoolean() sparse?: boolean;
  @IsOptional() @IsBoolean() background?: boolean;
}
export class DropIndexDto {
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_]+$/) collection!: string;
  @IsString() @IsNotEmpty() indexName!: string;
}
export class InspectIndexDto {
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_]+$/) collection!: string;
  @IsOptional() @IsString() @IsNotEmpty() name?: string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => IndexFieldDto)
  fields?: IndexFieldDto[];
}
export class FieldCardinalityDto {
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_]+$/) collection!: string;
  @IsString() @IsNotEmpty() @Matches(/^[a-zA-Z0-9_.]+$/) field!: string;
  @IsOptional() @IsBoolean() includeNull?: boolean;
  @IsOptional() @IsBoolean() exact?: boolean;
  @IsOptional() @IsInt() @Min(1) sampleSize?: number;
  @IsOptional() @IsInt() @Min(100) maxTimeMs?: number;
}
