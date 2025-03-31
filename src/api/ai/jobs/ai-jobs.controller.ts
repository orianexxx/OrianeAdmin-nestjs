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
import { AiJobsService } from './ai-jobs.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';

@Controller('ai/jobs')
export class AiJobsController {
  constructor(private readonly aiJobsService: AiJobsService) {}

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
    return this.aiJobsService.getAiJobs(offset, limit, search);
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
    return this.aiJobsService.getWatchedVideosStatsByShortcode(shortcode);
  }

  @Get(':id/published-date')
  @ApiOperation({ summary: 'Get published date for an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Published date retrieved successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getPublishedDate(@Param('id') id: string): Promise<Date> {
    return this.aiJobsService.getPublishedDate(id);
  }

  @Get('monitored-videos-by-usernames')
  @ApiOperation({ summary: 'Get video codes by usernames' })
  @ApiResponse({
    status: 200,
    description: 'Handles with video counts retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getMonitoredVideosByUsernames(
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
    return this.aiJobsService.getMonitoredVideosByUsernames(
      parsedOffset,
      parsedLimit,
      search,
    );
  }

  @Get(':id/run-job')
  @ApiOperation({ summary: 'Run an AI job' })
  @ApiResponse({
    status: 200,
    description: 'Job started successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async runJob(@Param('id') id: string): Promise<{
    total: number;
    dispatched: number;
  }> {
    return this.aiJobsService.runJob(id);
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
    return this.aiJobsService.getJobAnalysisProgress(id);
  }

  @Get('code/:code')
  @ApiOperation({ summary: 'Get an AI job by code' })
  @ApiResponse({
    status: 200,
    description: 'AI job retrieved successfully',
  })
  async getAiJobByCode(@Param('code') code: string): Promise<AiJob> {
    return this.aiJobsService.getAiJobByCode(code);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an AI job by ID' })
  @ApiResponse({
    status: 200,
    description: 'AI job retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'AI job not found' })
  async getAiJob(@Param('id') id: string): Promise<AiJob> {
    return this.aiJobsService.getAiJob(id);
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
      return this.aiJobsService.postAiJob(jobData);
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
    return this.aiJobsService.putAiJob(jobData);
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
    return this.aiJobsService.patchAiJob(id, jobData);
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
}
