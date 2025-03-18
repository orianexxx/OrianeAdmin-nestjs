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
import { AiResultsService } from './ai-results.service';
import type { AiResult, AiResultPost, AiResults } from './ai-results.interface';

@Controller('ai/results')
export class AiResultsController {
  constructor(private readonly aiResultsService: AiResultsService) {}

  @Get()
  async getAiResults(
    @Query('offset', ParseIntPipe)
    offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    return this.aiResultsService.getAiResults(offset, limit, search);
  }

  @Get('mock')
  async getFakeAiResults(
    @Query('offset') offset: string,
    @Query('limit') limit: string,
    @Query('search') search?: string,
  ) {
    const off = parseInt(offset, 10) || 0;
    const lim = parseInt(limit, 10) || 10;

    return this.aiResultsService.fakeAIResults(off, lim, search);
  }

  @Get('mock-match')
  async getFakeAiMatches(
    @Query('offset', ParseIntPipe)
    offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    return this.aiResultsService.fakeAIMatches(offset, limit, search);
  }

  @Get()
  async getAiMatches(
    @Query('offset', ParseIntPipe)
    offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    return this.aiResultsService.getAiMatches(offset, limit, search);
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
