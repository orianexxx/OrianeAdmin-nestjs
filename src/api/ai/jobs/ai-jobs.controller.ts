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
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { AiJobsService } from './ai-jobs.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';

@Controller('ai/jobs')
export class AiJobsController {
  constructor(
    private readonly aiJobsService: AiJobsService,
    @InjectQueue('aiJobsQueue') private readonly aiJobsQueue: Queue,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all AI jobs' })
  @ApiResponse({
    status: 200,
    description: 'All AI jobs retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getAiJobs(
    @Query('offset', ParseIntPipe) offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiJobs; total: number }> {
    return await this.aiJobsService.getAiJobs(offset, limit, search);
  }

  @Get('watched-videos-stats/:shortcode')
  @ApiOperation({ summary: 'Get watched videos stats by shortcode' })
  @ApiResponse({
    status: 200,
    description: 'Watched videos stats retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getWatchedVideosStatsByShortcode(
    @Param('shortcode') shortcode: string,
  ): Promise<{
    published_at: Date;
    watched_videos: number;
    extracted: number;
  }> {
    return await this.aiJobsService.getWatchedVideosStatsByShortcode(shortcode);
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

  @Get(':monitoredVideo/:model/run-job')
  async runJob(
    @Param('monitoredVideo') monitoredVideo: string,
    @Param('model') model: string,
  ): Promise<{ message: string }> {
    await this.aiJobsQueue.add('run-job', { monitoredVideo, model });
    return { message: 'Job enqueued successfully' };
  }

  @Get(':id/run-job')
  async runJobById(@Param('id') id: string): Promise<{ message: string }> {
    this.aiJobsQueue
      .add('run-job', { jobId: id })
      .catch((err) => console.error(`Error enqueuing job: ${err.message}`));
    return { message: 'Job enqueued successfully' };
  }

  @Get(':id/progress')
  @ApiOperation({ summary: 'Get analysis progress for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Analysis progress retrieved successfully',
  })
  async getJobAnalysisProgress(
    @Param('id') id: string,
  ): Promise<{ total: number; analyzed: number; progress: number }> {
    return await this.aiJobsService.getJobAnalysisProgressOptimal(id);
  }

  @Get(':id/progress-in-memory')
  @ApiOperation({ summary: 'Get the progress history for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Progress history retrieved successfully',
  })
  async getJobProgressHistory(
    @Param('id') id: string,
  ): Promise<{ total: number; analyzed: number; progress: number }> {
    return await this.aiJobsService.getJobProgressHistory(id);
  }

  @Get(':id/total-processed-videos')
  @ApiOperation({ summary: 'Get the total processed videos for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Total processed videos retrieved successfully',
  })
  async getJobProcessedVideosSum(@Param('id') id: string): Promise<{
    total: number;
  }> {
    return await this.aiJobsService.getJobProcessedVideosSum(id);
  }

  @Get(':id/state')
  @ApiOperation({ summary: 'Get the state of an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Job state retrieved successfully',
  })
  async getJobState(@Param('id') id: string): Promise<{ state: string }> {
    return await this.aiJobsService.getJobState(id);
  }

  @Get('code/:code')
  @ApiOperation({ summary: 'Get an AI job by code' })
  @ApiResponse({
    status: 200,
    description: 'AI job retrieved successfully',
  })
  async getAiJobByCode(@Param('code') code: string): Promise<AiJob> {
    return await this.aiJobsService.getAiJobByCode(code);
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

  @Get('all-thresholds')
  @ApiOperation({ summary: 'Get all jobs thresholds' })
  @ApiResponse({
    status: 200,
    description: 'All jobs thresholds retrieved successfully',
  })
  async getAllThresholds(): Promise<Record<string, number>> {
    return await this.aiJobsService.getAllThresholds();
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

  @Post()
  @ApiOperation({ summary: 'Create an AI job' })
  @ApiResponse({
    status: 201,
    description: 'AI job created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async createAiJob(@Body() jobData: AiJobPost): Promise<AiJob | null> {
    try {
      return await this.aiJobsService.postAiJob(jobData);
    } catch (error) {
      console.error(error);
      return null;
    }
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
}
