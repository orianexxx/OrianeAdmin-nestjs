import {
  Controller,
  Get,
  Post,
  Put,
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
  async getAiJobs(
    @Query('offset', ParseIntPipe) offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiJobs; total: number }> {
    return this.aiJobsService.getAiJobs(offset, limit, search);
  }

  @Get('watched-videos-stats/:shortcode')
  async getWatchedVideosStatsByShortcode(
    @Param('shortcode') shortcode: string,
  ): Promise<{
    published_at: Date;
    watched_videos: number;
    extracted: number;
  }> {
    return this.aiJobsService.getWatchedVideosStatsByShortcode(shortcode);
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

  @Get(':id')
  async getAiJob(@Param('id') id: string): Promise<AiJob> {
    return this.aiJobsService.getAiJob(id);
  }

  @Post()
  async createAiJob(@Body() jobData: AiJobPost): Promise<AiJob | null> {
    try {
      return this.aiJobsService.postAiJob(jobData);
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  @Put(':id')
  async updateAiJob(
    @Param('id') id: string,
    @Body() jobData: AiJob,
  ): Promise<AiJob> {
    jobData.id = id;
    return this.aiJobsService.putAiJob(jobData);
  }

  @Delete(':id')
  async deleteAiJob(@Param('id') id: string): Promise<{ message: string }> {
    await this.aiJobsService.deleteAiJob(id);
    return { message: `Job with ID ${id} has been deleted` };
  }
}
