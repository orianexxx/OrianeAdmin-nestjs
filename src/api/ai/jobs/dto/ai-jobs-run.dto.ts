import { ApiProperty, PartialType, PickType } from '@nestjs/swagger';
import { ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AiJobsRun } from '../../../../entities/ai-jobs-run.entity'; // Adjust path
import { AiJob } from '../../../../entities/ai-jobs.entity';

// This DTO could be used internally when creating AiJobsRun records
export class CreateAiJobsRunInternalDto extends PickType(AiJobsRun, [
  'jobId',
  'comparisonsToProcess',
  'state',
  'estimatedCost',
  'startedAt',
  // Ensure aiJob relationship can be set via jobId or AiJob object
] as const) {
  aiJob?: AiJob; // Optional if setting via jobId primarily
}

export class UpdateAiJobsRunInternalDto extends PartialType(
  PickType(AiJobsRun, [
    'comparisonsProcessed',
    'comparisonsFailed',
    'lastVideoCode',
    'lastPublishedDate',
    'finishedAt',
    'state',
    'warningsCount',
  ] as const),
) {}

export class AiJobsRunBasicResponseDto extends PickType(AiJobsRun, [
  'id',
  'createdAt',
  'jobId',
  'comparisonsToProcess',
  'comparisonsProcessed',
  'comparisonsFailed',
  'lastVideoCode',
  'lastPublishedDate',
  'startedAt',
  'finishedAt',
  'state',
  'warningsCount',
  'estimatedCost',
] as const) {}

export class GetAiJobRunsResponseDto {
  @ApiProperty({ type: () => [AiJobsRunBasicResponseDto] })
  @ValidateNested({ each: true })
  @Type(() => AiJobsRunBasicResponseDto)
  data: AiJobsRunBasicResponseDto[];

  @ApiProperty({ example: 20 })
  totalInJob: number; // Total runs for a specific job
}
