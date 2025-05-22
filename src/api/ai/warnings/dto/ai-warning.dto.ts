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
export class CreateAiWarningDto extends OmitType(AiWarning, [
  'id',
  'createdAt',
  'aiJob',
  'aiJobsRun',
] as const) {
  @ApiProperty({
    description: 'Associated Job ID (UUID).',
    required: false,
    nullable: true,
  })
  @IsUUID()
  @IsOptional()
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

export class UpdateAiWarningDto extends PartialType(CreateAiWarningDto) {}
export class PaginatedAiWarningsResponseDto {
  @ApiProperty({ type: () => [AiWarning] })
  @ValidateNested({ each: true })
  @Type(() => AiWarning)
  data: AiWarning[];

  @ApiProperty({ example: 100 })
  total: number;
}
