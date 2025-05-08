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
import { AiErrorsService } from './ai-errors.service';
import type { AiError, AiErrorPost, AiErrors } from './ai-errors.interface';

@ApiTags('AI Errors')
@Controller('ai-errors')
export class AiErrorsController {
  constructor(private readonly aiErrorsService: AiErrorsService) {}

  @Get()
  async getAiErrors(
    @Query('offset', ParseIntPipe) offset: number,
    @Query('limit', ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ): Promise<{ data: AiErrors; total: number }> {
    return this.aiErrorsService.getAiErrors(offset, limit, search);
  }

  @Get(':id')
  async getAiError(@Param('id') id: string): Promise<AiError> {
    return this.aiErrorsService.getAiError(id);
  }

  @Post()
  async createAiError(@Body() jobData: AiErrorPost): Promise<AiError> {
    return this.aiErrorsService.postAiError(jobData);
  }

  @Put(':id')
  async updateAiError(
    @Param('id') id: string,
    @Body() jobData: AiError,
  ): Promise<AiError> {
    jobData.id = id;
    return this.aiErrorsService.putAiError(jobData);
  }

  @Delete(':id')
  async deleteAiError(@Param('id') id: string): Promise<{ message: string }> {
    await this.aiErrorsService.deleteAiError(id);
    return { message: `Error with ID ${id} has been deleted` };
  }
}
