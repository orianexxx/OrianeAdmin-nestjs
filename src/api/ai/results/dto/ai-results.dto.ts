// src/ai-results/dto/ai-results.dto.ts
import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import {
  IsString,
  IsUUID,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsNumber,
  IsArray,
  ValidateNested,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AiResult } from '../../../../entities/ai-results.entity'; // Import the entity

// DTO for common query parameters (pagination, sorting, search)
export class GetAiResultsQueryDto {
  @ApiProperty({
    description: 'Number of records to skip.',
    required: false,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @ApiProperty({
    description: 'Maximum number of records to return.',
    required: false,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;

  @ApiProperty({
    description: 'Sort order.',
    enum: ['asc', 'desc'],
    required: false,
    default: 'desc',
  })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  order?: 'asc' | 'desc' = 'desc';

  @ApiProperty({
    description: 'Field to sort by.',
    required: false,
    default: 'createdAt',
  })
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiProperty({ description: 'Search term.', required: false })
  @IsOptional()
  @IsString()
  search?: string;
}

// DTO for getting matches count by job ID
export class GetAiMatchesCountQueryDto {
  @ApiProperty({
    description: 'Similarity threshold.',
    type: Number,
    format: 'float',
    default: 0.5,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  threshold?: number = 0.5;
}

// DTO for creating an AiResult (based on AiResultPostPayload type we discussed)
// Omit auto-generated fields and relations that should be set via IDs
export class CreateAiResultDto extends OmitType(AiResult, [
  'id',
  'createdAt',
  'aiJob', // Relation object
  'aiJobsRun', // Relation object
] as const) {
  // Ensure all required fields from AiResult (excluding omitted ones) are here
  // and validated. TypeORM entity decorators for nullability and defaults
  // will define what's truly required at DB level.
  // class-validator decorators here define API contract.

  @ApiProperty()
  @IsUUID()
  jobId: string;

  @ApiProperty()
  @IsUUID()
  jobRunId: string;

  @ApiProperty()
  @IsString()
  model: string;

  @ApiProperty()
  @IsString()
  monitoredVideo: string;

  @ApiProperty()
  @IsString()
  watchedVideo: string;

  @ApiProperty({ type: 'number', format: 'float' })
  @IsNumber()
  similarity: number;

  @ApiProperty({ type: 'number', format: 'float' })
  @IsNumber()
  avgSimilarity: number;

  @ApiProperty({ type: 'number', format: 'float' })
  @IsNumber()
  stdSimilarity: number;

  @ApiProperty({ type: 'number', format: 'float' })
  @IsNumber()
  maxSimilarity: number;

  @ApiProperty({
    description: 'Array of frame numbers and their similarity scores',
    type: () => [FrameResultItemDto],
    isArray: true,
  })
  @IsArray()
  @ValidateNested({ each: true }) // Validate each object in the array
  @Type(() => FrameResultItemDto) // Ensure class-transformer transforms plain objects to FrameResultItemDto instances
  frameResults: FrameResultItemDto[];

  @ApiProperty({ type: 'number', format: 'float' })
  @IsNumber()
  processedInSecs: number;
}

// DTO for updating an AiResult (usually a subset of fields)
export class UpdateAiResultDto extends PartialType(CreateAiResultDto) {}

// DTO for the response of a single AiResult (can be the entity itself or a stripped-down version)
// For now, we can assume the entity AiResult is fine for responses.
// If you need to transform or omit fields for responses, create a specific Response DTO.
// Example: export class AiResultResponseDto extends AiResult {}

// DTO for paginated AiResult list response
export class PaginatedAiResultsResponseDto {
  @ApiProperty({ type: () => [AiResult] }) // Using the entity for data items
  @ValidateNested({ each: true })
  @Type(() => AiResult) // Important for class-transformer if you transform responses
  data: AiResult[];

  @ApiProperty({ example: 100 })
  total: number;
}

export class FrameResultItemDto {
  @ApiProperty({ description: 'Frame number', example: 1 })
  @IsInt()
  frame_number: number;

  @ApiProperty({
    description: 'Similarity score for the frame',
    example: 0.95,
    type: 'number',
    format: 'float',
  })
  @IsNumber()
  @Min(0)
  @Max(1)
  similarity: number;
}
