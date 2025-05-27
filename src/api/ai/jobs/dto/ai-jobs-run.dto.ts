import { ApiProperty, PartialType, PickType } from '@nestjs/swagger';
import { ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AiJobsRun } from '../../../../entities/ai-jobs-run.entity';
import { AiJob } from '../../../../entities/ai-jobs.entity';

export class CreateAiJobsRunInternalDto extends PickType(AiJobsRun, [
  'jobId',
  'comparisonsToProcess',
  'state',
  'estimatedCost',
  'startedAt',
] as const) {
  aiJob?: AiJob;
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
  totalInJob: number;
}
