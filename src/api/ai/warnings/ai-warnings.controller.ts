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
import { AiWarningsService } from './ai-warnings.service';
import type {
  AiWarning,
  AiWarningPost,
  AiWarnings,
} from './ai-warnings.interface';

@ApiTags('AI Warnings')
@Controller('ai-warnings')
export class AiWarningsController {
  constructor(private readonly aiWarningsService: AiWarningsService) {}

  @Get()
  async getAiWarnings(
    @Query('offset', ParseIntPipe) offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiWarnings; total: number }> {
    return this.aiWarningsService.getAiWarnings(offset, limit, search);
  }

  @Get(':id')
  async getAiWarning(@Param('id') id: string): Promise<AiWarning> {
    return this.aiWarningsService.getAiWarning(id);
  }

  @Post()
  async createAiWarning(@Body() jobData: AiWarningPost): Promise<AiWarning> {
    return this.aiWarningsService.postAiWarning(jobData);
  }

  @Put(':id')
  async updateAiWarning(
    @Param('id') id: string,
    @Body() jobData: AiWarning,
  ): Promise<AiWarning> {
    jobData.id = id;
    return this.aiWarningsService.putAiWarning(jobData);
  }

  @Delete(':id')
  async deleteAiWarning(@Param('id') id: string): Promise<{ message: string }> {
    await this.aiWarningsService.deleteAiWarning(id);
    return { message: `Warning with ID ${id} has been deleted` };
  }
}
