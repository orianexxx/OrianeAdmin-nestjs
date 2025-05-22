import { ApiProperty, PartialType, PickType } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsBoolean,
  IsNotEmpty,
  IsIn,
  IsNumber,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MODELS } from '../../../../models/models';
import { AiJob } from '../../../../entities/ai-jobs.entity';

export class QueueAiJobDto {
  @ApiProperty({
    description: 'Shortcode of the video to be monitored.',
    example: 'CXYZ123ABC',
  })
  @IsString()
  @IsNotEmpty()
  monitoredVideo: string;

  @ApiProperty({
    description: 'AI model to be used.',
    enum: MODELS,
    example: 'SSCD',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(MODELS)
  model: string;

  @ApiProperty({
    description: 'Whether to use GPU for processing.',
    default: false,
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  useGpu?: boolean = false;

  @ApiProperty({
    description: 'Threshold for the AI model.',
    default: 0.5,
    required: false,
    type: 'number',
    format: 'float',
  })
  @IsNumber()
  @Min(0)
  @Max(1)
  @IsOptional()
  threshold?: number;
}

// DTO for updating an existing AiJob (e.g., its threshold)
export class UpdateAiJobDto extends PartialType(
  PickType(AiJob, ['threshold', 'useGpu', 'model'] as const), // Specify only updatable fields
) {
  // You can add other specific fields if they are updatable, e.g. a job 'name' or 'state' if AiJob had them
}

export class GetAiJobsQueryDto {
  @ApiProperty({
    description: 'Number of records to skip.',
    required: false,
    default: 0,
    type: Number,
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
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;

  @ApiProperty({
    description: 'Search term (e.g., by monitoredVideo or model).',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;
}

export class AiJobBasicResponseDto extends PickType(AiJob, [
  'id',
  'createdAt',
  'model',
  'useGpu',
  'monitoredVideo',
  'publishDate',
  'threshold',
  // Add 'state' here if AiJob entity gets a state field
] as const) {}

export class GetAiJobsResponseDto {
  @ApiProperty({ type: () => [AiJobBasicResponseDto] })
  @ValidateNested({ each: true })
  @Type(() => AiJobBasicResponseDto)
  data: AiJobBasicResponseDto[];

  @ApiProperty({ example: 100 })
  total: number;
}

// DTO for the response of the main runJob method (executed by Bull Processor)
export class RunJobResultDto {
  @ApiProperty()
  jobId: string;

  @ApiProperty()
  runId: string;

  @ApiProperty()
  totalVideosFound: number;

  @ApiProperty()
  videosDispatched: number;

  @ApiProperty()
  finalRunState: string;
}

export class MonitoredVideoCodeDetailsDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsBoolean()
  is_extracted: boolean; // Matches the field selected in the service
}

export class MonitoredVideoGroupDto {
  @ApiProperty()
  @IsString()
  username: string;

  @ApiProperty({ type: () => [MonitoredVideoCodeDetailsDto] })
  @ValidateNested({ each: true })
  @Type(() => MonitoredVideoCodeDetailsDto)
  video_codes: MonitoredVideoCodeDetailsDto[];
}

export class GetMonitoredVideosResponseDto {
  @ApiProperty({ type: () => [MonitoredVideoGroupDto] })
  @ValidateNested({ each: true })
  @Type(() => MonitoredVideoGroupDto)
  data: MonitoredVideoGroupDto[];

  @ApiProperty()
  @IsInt()
  total: number;
}
