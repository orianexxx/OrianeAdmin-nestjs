import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AiJobsService } from './ai-jobs.service';
import type { AiJob, AiJobRun, AiJobs } from './ai-jobs.interface';

@ApiTags('Ai Jobs')
@Controller('ai-jobs')
export class AiJobsController {
  constructor(private readonly aiJobsService: AiJobsService) {}

  @Get('videos-to-compare-stats/:shortcode')
  @ApiOperation({ summary: 'Get videos to compare stats by shortcode' })
  @ApiResponse({
    status: 200,
    description: 'Videos to compare stats retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getVideosToCompareStatsByShortcode(
    @Param('shortcode') shortcode: string,
  ): Promise<{
    published_at: Date;
    total: number;
    downloaded: number;
    extracted: number;
  }> {
    return await this.aiJobsService.getVideosToCompareStatsByShortcode(
      shortcode,
    );
  }

  @Get('monitored-videos-by-usernames-or-codes')
  @ApiOperation({ summary: 'Get video codes by usernames or codes' })
  @ApiResponse({
    status: 200,
    description: 'Handles with video counts retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getMonitoredVideosByUsernamesOrCodes(
    @Query('offset') offset: string,
    @Query('limit') limit: string,
    @Query('search') search?: string,
  ): Promise<{
    data: {
      username: string;
      video_codes: {
        code: string;
        is_extracted: boolean;
      }[];
    }[];
    total: number;
  }> {
    const parsedOffset = parseInt(offset, 10) || 0;
    const parsedLimit = parseInt(limit, 10) || 500;
    return await this.aiJobsService.getMonitoredVideosByUsernamesOrCodes(
      parsedOffset,
      parsedLimit,
      search,
    );
  }

  @Get('all-thresholds')
  @ApiOperation({ summary: 'Get all jobs thresholds' })
  @ApiResponse({
    status: 200,
    description: 'All jobs thresholds retrieved successfully',
  })
  async getAllThresholds(): Promise<Record<string, number>> {
    return await this.aiJobsService.getAllThresholds();
  }

  @Get('threshold/:id')
  @ApiOperation({ summary: 'Get the threshold for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Threshold retrieved successfully',
  })
  async getThreshold(@Param('id') id: string): Promise<number> {
    return await this.aiJobsService.getThreshold(id);
  }

  @Put(':id/update-threshold')
  @ApiOperation({ summary: 'Update the threshold for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Threshold updated successfully',
  })
  async updateThreshold(
    @Param('id') id: string,
    @Body('threshold') threshold: number,
  ): Promise<boolean> {
    return await this.aiJobsService.updateThreshold(id, threshold);
  }

  @Get('estimated-cost')
  @ApiOperation({ summary: 'Get estimated cost for all AI jobs' })
  @ApiResponse({
    status: 200,
    description: 'Estimated cost retrieved successfully',
  })
  async getEstimatedCostByComparisons(
    @Query('comparisons') comparisons: number,
  ): Promise<number> {
    return await this.aiJobsService.getEstimatedCostByComparisons(comparisons);
  }

  @Get(':id/estimated-cost')
  @ApiOperation({ summary: 'Get estimated cost for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Estimated cost retrieved successfully',
  })
  async getJobEstimatedCost(@Param('id') id: string): Promise<number> {
    return await this.aiJobsService.getJobEstimatedCost(id);
  }

  @Get(':runId/estimated-cost')
  @ApiOperation({ summary: 'Get estimated cost for an AI job run' })
  @ApiResponse({
    status: 200,
    description: 'Estimated cost retrieved successfully',
  })
  async getJobRunEstimatedCost(@Param('id') id: string): Promise<number> {
    return await this.aiJobsService.getJobRunEstimatedCost(id);
  }

  @Get()
  @ApiOperation({ summary: 'Get all AI jobs' })
  @ApiResponse({
    status: 200,
    description: 'All AI jobs retrieved successfully.',
  })
  async getAiJobs(
    @Query('offset', ParseIntPipe) offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiJobs; total: number }> {
    return await this.aiJobsService.getAiJobs(offset, limit, search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an AI job by ID' })
  @ApiResponse({
    status: 200,
    description: 'AI job retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'AI job not found' })
  async getAiJob(@Param('id') id: string): Promise<AiJob> {
    return await this.aiJobsService.getAiJob(id);
  }

  @Get('code/:code')
  @ApiOperation({ summary: 'Get an AI jobs by monitored video code' })
  @ApiResponse({
    status: 200,
    description: 'AI job retrieved successfully',
  })
  async getAiJobsByCode(@Param('code') code: string): Promise<AiJob[]> {
    return await this.aiJobsService.getAiJobsByCode(code);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an AI job' })
  @ApiResponse({
    status: 200,
    description: 'AI job updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async updateAiJob(
    @Param('id') id: string,
    @Body() jobData: AiJob,
  ): Promise<AiJob> {
    jobData.id = id;
    return await this.aiJobsService.putAiJob(jobData);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Patch an AI job' })
  @ApiResponse({
    status: 200,
    description: 'AI job patched successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async patchAiJob(
    @Param('id') id: string,
    @Body() jobData: Partial<AiJob>,
  ): Promise<AiJob> {
    return await this.aiJobsService.patchAiJob(id, jobData);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an AI job' })
  @ApiResponse({
    status: 200,
    description: 'AI job deleted successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async deleteAiJob(@Param('id') id: string): Promise<{ message: string }> {
    await this.aiJobsService.deleteAiJob(id);
    return { message: `Job with ID ${id} has been deleted` };
  }

  @Post(':monitoredVideo/:model/:gpu/start-job')
  @ApiOperation({ summary: 'Start an AI job' })
  @ApiResponse({
    status: 200,
    description: 'AI job started successfully',
  })
  async startJob(
    @Param('monitoredVideo') monitoredVideo: string,
    @Param('model') model: string,
    @Param('useGpu') useGpu: number, // 1 or 0
  ): Promise<{
    aiJob: AiJob;
    aiJobRun: AiJobRun;
  }> {
    return await this.aiJobsService.startJob(
      monitoredVideo,
      model,
      Boolean(useGpu),
    );
  }

  @Post(':id/run-job')
  @ApiOperation({ summary: 'Run an AI job by ID' })
  @ApiResponse({
    status: 200,
    description: 'AI job run retrieved successfully',
  })
  async runJobById(@Param('id') id: string): Promise<AiJobRun> {
    return await this.aiJobsService.runJob(id);
  }

  @Get(':id/username')
  @ApiOperation({ summary: 'Get monitored content username for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Monitored content username retrieved successfully',
  })
  async getMonitoredContentUsername(@Param('id') id: string): Promise<string> {
    return await this.aiJobsService.getMonitoredContentUsername(id);
  }

  @Get(':id/published-date')
  @ApiOperation({ summary: 'Get published date for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Published date retrieved successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getPublishedDate(@Param('id') id: string): Promise<Date> {
    return await this.aiJobsService.getPublishedDate(id);
  }

  @Get(':id/new-contents')
  @ApiOperation({ summary: 'Get new contents for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'New contents retrieved successfully',
  })
  async getNewContents(
    @Param('id') id: string,
  ): Promise<{ total: number; downloaded: number; extracted: number }> {
    return await this.aiJobsService.getNewContents(id);
  }

  @Get(':id/runs')
  @ApiOperation({ summary: 'Get all runs for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'All runs retrieved successfully',
  })
  async getAiJobRuns(@Param('id') id: string): Promise<AiJobRun[]> {
    return await this.aiJobsService.getAiJobRuns(id);
  }

  @Get(':id/:runId')
  @ApiOperation({ summary: 'Get an AI job run by ID' })
  @ApiResponse({
    status: 200,
    description: 'AI job run retrieved successfully',
  })
  async getAiJobRunById(
    @Param('id') id: string,
    @Param('runId') runId: string,
  ): Promise<AiJobRun> {
    return await this.aiJobsService.getAiJobRunById(id, runId);
  }
}
