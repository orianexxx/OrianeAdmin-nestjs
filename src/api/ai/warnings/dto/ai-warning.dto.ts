// src/ai-warnings/dto/ai-warning.dto.ts
import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import {
  IsString,
  IsUUID,
  IsOptional,
  IsInt,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AiWarning } from '../../../../entities/ai-warnings.entity';

// DTO for listing AI Warnings with pagination and search
export class GetAiWarningsQueryDto {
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

  @ApiProperty({ description: 'Search term for warnings.', required: false })
  @IsOptional()
  @IsString()
  search?: string;
}

// DTO for creating an AiWarning
// Based on AiWarningPostPayload (Omit id, createdAt, and relation objects)
export class CreateAiWarningDto extends OmitType(AiWarning, [
  'id',
  'createdAt',
  'aiJob', // Relation object
  'aiJobsRun', // Relation object
] as const) {
  // Add class-validator decorators to properties inherited from AiWarning
  // if they are not already present or need overriding for API contract.
  // For example, if AiWarning entity has jobId as just `string`, but for creation it's mandatory:
  @ApiProperty({
    description: 'Associated Job ID (UUID).',
    required: false,
    nullable: true,
  })
  @IsUUID()
  @IsOptional() // Based on entity's nullable: true
  jobId: string | null;

  @ApiProperty({
    description: 'Watched video shortcode related to the warning.',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  watchedVideo: string | null;

  @ApiProperty({
    description: 'The warning message text.',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  warningMessage: string | null;

  @ApiProperty({
    description: 'Associated Job Run ID (UUID).',
    required: false,
    nullable: true,
  })
  @IsUUID()
  @IsOptional()
  jobRunId: string | null;
}

// DTO for updating an AiWarning (all fields optional)
export class UpdateAiWarningDto extends PartialType(CreateAiWarningDto) {}

// DTO for paginated AiWarning list response
export class PaginatedAiWarningsResponseDto {
  @ApiProperty({ type: () => [AiWarning] }) // Using the entity for data items
  @ValidateNested({ each: true }) // If AiWarning itself had nested validated objects
  @Type(() => AiWarning)
  data: AiWarning[];

  @ApiProperty({ example: 100 })
  total: number;
}
