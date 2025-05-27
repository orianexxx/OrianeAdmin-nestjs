import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ValidationPipe,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Logger,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AiJobsService } from './ai-jobs.service';
import {
  GetAiJobsQueryDto,
  GetAiJobsResponseDto,
  UpdateAiJobDto,
  QueueAiJobDto,
  GetMonitoredVideosResponseDto,
  AiJobBasicResponseDto,
} from './dto/ai-jobs.dto';
import {
  AiJobsRunBasicResponseDto,
  GetAiJobRunsResponseDto,
} from './dto/ai-jobs-run.dto';

@ApiTags('AI Jobs')
@ApiBearerAuth()
@Controller('ai-jobs')
export class AiJobsController {
  private readonly logger = new Logger(AiJobsController.name);

  constructor(private readonly aiJobsService: AiJobsService) {}

  @Post('start-workflow')
  @ApiOperation({
    summary: 'Start a new AI job workflow (creates AiJob and first AiJobsRun)',
  })
  @ApiBody({ type: QueueAiJobDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'AI job and first run created successfully.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Duplicate job definition.',
  })
  async startJobWorkflow(@Body(ValidationPipe) dto: QueueAiJobDto): Promise<{
    aiJob: AiJobBasicResponseDto;
    aiJobRun: AiJobsRunBasicResponseDto;
  }> {
    this.logger.log(
      `Request to start job workflow for video: ${dto.monitoredVideo}, model: ${dto.model}`,
    );
    return this.aiJobsService.startJobWorkflow(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all AI job definitions' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of AI job definitions.',
    type: GetAiJobsResponseDto,
  })
  async getAiJobDefinitions(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetAiJobsResponseDto> {
    return this.aiJobsService.getAiJobs(queryDto);
  }

  @Get('by-id/:id')
  @ApiOperation({ summary: 'Get an AI job definition by its ID' })
  @ApiParam({
    name: 'id',
    description: 'UUID of the AiJob definition',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'AI job definition retrieved successfully.',
    type: AiJobBasicResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI job definition not found',
  })
  async getAiJobDetails(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiJobBasicResponseDto> {
    return this.aiJobsService.getAiJobDetails(id);
  }

  @Get('by-monitored-code/:code')
  @ApiOperation({ summary: 'Get AI job definitions by monitored video code' })
  @ApiParam({ name: 'code', description: 'Monitored video code', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of AI job definitions for the code.',
    type: [AiJobBasicResponseDto],
  })
  async getAiJobsByMonitoredVideoCode(
    @Param('code') code: string,
  ): Promise<AiJobBasicResponseDto[]> {
    return this.aiJobsService.getAiJobsByMonitoredVideoCode(code);
  }

  @Patch(':id/definition')
  @ApiOperation({
    summary:
      'Partially update an AI job definition (e.g., threshold, model, useGpu)',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the AiJob definition to update',
    type: String,
  })
  @ApiBody({ type: UpdateAiJobDto })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'AI job definition updated successfully.',
    type: AiJobBasicResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI job not found.',
  })
  async patchAiJobDefinition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateDto: UpdateAiJobDto,
  ): Promise<AiJobBasicResponseDto> {
    return this.aiJobsService.updateAiJobDefinition(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete an AI job definition (and its runs if cascaded)',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the AiJob definition to delete',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'AI job definition deleted successfully',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI job not found.',
  })
  async deleteAiJob(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.aiJobsService.deleteAiJob(id);
  }

  @Get(':jobId/runs')
  @ApiOperation({ summary: 'Get all runs for a specific AI job' })
  @ApiParam({
    name: 'jobId',
    description: 'UUID of the parent AiJob',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of all runs for the job.',
    type: GetAiJobRunsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent AiJob not found.',
  })
  async getAllRunsForJob(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetAiJobRunsResponseDto> {
    return this.aiJobsService.getAllRunsForJob(jobId, queryDto);
  }

  @Get(':jobId/runs/:runId')
  @ApiOperation({
    summary: 'Get a specific AI job run by its ID and parent job ID',
  })
  @ApiParam({
    name: 'jobId',
    description: 'UUID of the parent AiJob',
    type: String,
  })
  @ApiParam({
    name: 'runId',
    description: 'UUID of the AiJobsRun',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'AI job run details retrieved successfully.',
    type: AiJobsRunBasicResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job or Job Run not found.',
  })
  async getSpecificAiJobRun(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ): Promise<AiJobsRunBasicResponseDto> {
    return this.aiJobsService.getSpecificAiJobRun(jobId, runId);
  }

  @Get('stats/videos-to-compare/:shortcode')
  @ApiOperation({
    summary:
      'Get statistics of videos to compare against a monitored video shortcode',
  })
  @ApiParam({
    name: 'shortcode',
    description: 'The shortcode of the monitored video',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Statistics retrieved successfully.',
  })
  async getVideosToCompareStatsByMonitoredVideo(
    @Param('shortcode') shortcode: string,
  ): Promise<{
    published_at: Date;
    total_watched_after: number;
    downloaded_after: number;
    extracted_after: number;
  }> {
    return await this.aiJobsService.getVideosToCompareStatsByMonitoredVideo(
      shortcode,
    );
  }

  @Get('stats/monitored-content-groups')
  @ApiOperation({
    summary: 'Get monitored content video codes, grouped by username',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Grouped monitored content retrieved successfully.',
    type: GetMonitoredVideosResponseDto,
  })
  async getMonitoredContentGroupedByUser(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetMonitoredVideosResponseDto> {
    return await this.aiJobsService.getMonitoredContentGroupedByUser(queryDto);
  }

  @Patch(':id/update-threshold')
  @ApiOperation({
    summary: 'Update an AI job threshold',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the AiJob definition to update',
    type: String,
  })
  @ApiBody({ type: UpdateAiJobDto })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'AI job definition updated successfully.',
    type: AiJobBasicResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI job not found.',
  })
  async updateAiJobThreshold(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateDto: { threshold: number },
  ): Promise<AiJobBasicResponseDto> {
    return this.aiJobsService.updateJobThreshold(id, updateDto);
  }

  @Get(':id/threshold')
  @ApiOperation({ summary: 'Get the threshold for a specific AI job' })
  @ApiParam({ name: 'id', description: 'UUID of the AiJob', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Threshold retrieved successfully.',
    type: Number,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job not found.',
  })
  async getJobThresholdValue(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<number> {
    return await this.aiJobsService.getJobThresholdValue(id);
  }

  @Get(':id/aggregated-cost')
  @ApiOperation({
    summary:
      'Get total aggregated estimated cost for an AI job (sum of its runs)',
  })
  @ApiParam({ name: 'id', description: 'UUID of the AiJob', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Aggregated estimated cost retrieved successfully.',
    type: Number,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job not found.',
  })
  async getAggregatedEstimatedCostForJob(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<number> {
    return await this.aiJobsService.getAggregatedEstimatedCostForJob(id);
  }

  @Get('run/:runId/estimated-cost')
  @ApiOperation({ summary: 'Get estimated cost for a specific AI job run' })
  @ApiParam({
    name: 'runId',
    description: 'UUID of the AiJobsRun',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Estimated cost for the run retrieved successfully.',
    type: Number,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job Run not found.',
  })
  async getSpecificJobRunEstimatedCost(
    @Param('runId', ParseUUIDPipe) runId: string,
  ): Promise<number> {
    return await this.aiJobsService.getSpecificJobRunEstimatedCost(runId);
  }

  @Get(':id/username')
  @ApiOperation({ summary: 'Get monitored content username for an AI job' })
  @ApiParam({ name: 'id', description: 'UUID of the AiJob', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Monitored content username retrieved successfully.',
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job or related content not found.',
  })
  async getUsernameOfMonitoredVideoForJob(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<string> {
    return await this.aiJobsService.getUsernameOfMonitoredVideoForJob(id);
  }

  @Get(':id/published-date')
  @ApiOperation({
    summary:
      'Get the original published date of the monitored video for an AI job definition',
  })
  @ApiParam({ name: 'id', description: 'UUID of the AiJob', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Published date retrieved successfully.',
    type: Date,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job not found.',
  })
  async getJobDefinitionPublishedDate(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Date> {
    return await this.aiJobsService.getJobDefinitionPublishedDate(id);
  }

  @Get(':id/new-contents')
  @ApiOperation({
    summary:
      "Get statistics of new content relative to an AI job's monitored video publish date",
  })
  @ApiParam({ name: 'id', description: 'UUID of the AiJob', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'New content statistics retrieved successfully.',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Job not found.',
  })
  async getNewContentStatsRelativeToJobDate(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ total: number; downloaded: number; extracted: number }> {
    return await this.aiJobsService.getNewContentStatsRelativeToJobDate(id);
  }

  @Get('thresholds/all-active')
  @ApiOperation({ summary: 'Get thresholds for all active AI jobs' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'All active jobs thresholds retrieved successfully.',
    type: Object,
  })
  async getAllActiveJobsThresholds(): Promise<Record<string, number>> {
    return await this.aiJobsService.getAllActiveJobsThresholds();
  }

  @Get('costs/estimate-by-comparisons')
  @ApiOperation({
    summary: 'Get estimated cost based on number of comparisons',
  })
  @ApiQuery({ name: 'comparisons', type: Number, required: true })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Estimated cost retrieved successfully.',
    type: Number,
  })
  async calculateEstimatedCostByComparisons(
    @Query('comparisons', ParseIntPipe) comparisons: number,
  ): Promise<number> {
    return this.aiJobsService.calculateEstimatedCostByComparisons(comparisons);
  }
}
