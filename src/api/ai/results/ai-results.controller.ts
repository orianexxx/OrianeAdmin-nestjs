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
import { ApiTags } from '@nestjs/swagger';
import { AiResultsService } from './ai-results.service';
import type { AiResult, AiResultPost, AiResults } from './ai-results.interface';

@ApiTags('AI Results')
@Controller('ai-results')
export class AiResultsController {
  constructor(private readonly aiResultsService: AiResultsService) {}

  @Get('all')
  async getAiResults(
    @Query('offset', ParseIntPipe)
    offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('order') order?: 'asc' | 'desc' | null,
    @Query('sort_by') sortBy?: string | null,
    @Query('search') search?: string | null,
  ): Promise<{ data: AiResults; total: number }> {
    return this.aiResultsService.getAiResults(
      offset,
      limit,
      order,
      sortBy,
      search,
    );
  }

  @Get('matches')
  async getAiMatches(
    @Query('offset', ParseIntPipe)
    offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('order') order?: 'asc' | 'desc' | null,
    @Query('sort_by') sortBy?: string | null,
    @Query('search') search?: string | null,
  ): Promise<{ data: AiResults; total: number }> {
    return this.aiResultsService.getAiMatches(
      offset,
      limit,
      order,
      sortBy,
      search,
    );
  }

  @Get('matches/number/:jobId')
  async getAiMatchesByJobId(
    @Param('jobId') jobId: string,
    @Query('threshold') threshold: number = 0.5,
  ): Promise<{ matches: number }> {
    return this.aiResultsService.getAiMatchesByJobId(jobId, threshold);
  }

  @Post('matches/mistake/:id')
  async postAiMatchesMistake(
    @Param('id') id: string,
  ): Promise<{ message: string; success: boolean }> {
    return this.aiResultsService.postAiMatchesMistake(id);
  }

  @Get(':id')
  async getAiResult(@Param('id') id: string): Promise<AiResult> {
    return this.aiResultsService.getAiResult(id);
  }

  @Post()
  async createAiResult(@Body() jobData: AiResultPost): Promise<AiResult> {
    return this.aiResultsService.postAiResult(jobData);
  }

  @Put(':id')
  async updateAiResult(
    @Param('id') id: string,
    @Body() jobData: AiResult,
  ): Promise<AiResult> {
    jobData.id = id;
    return this.aiResultsService.putAiResult(jobData);
  }

  @Delete(':id')
  async deleteAiResult(@Param('id') id: string): Promise<{ message: string }> {
    await this.aiResultsService.deleteAiResult(id);
    return { message: `Result with ID ${id} has been deleted` };
  }
}
