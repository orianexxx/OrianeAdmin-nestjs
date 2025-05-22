// src/ai-results/ai-results.controller.ts
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe, // For validating UUIDs in path parameters
  ValidationPipe, // For validating DTOs
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AiResultsService } from './ai-results.service';
import { AiResult } from '../../../entities/ai-results.entity'; // Import TypeORM entity
import {
  GetAiResultsQueryDto,
  GetAiMatchesCountQueryDto,
  CreateAiResultDto,
  UpdateAiResultDto,
  PaginatedAiResultsResponseDto,
} from './dto/ai-results.dto';

@ApiTags('AI Results')
@Controller('ai-results')
export class AiResultsController {
  constructor(private readonly aiResultsService: AiResultsService) {}

  @Get('all')
  @ApiOperation({
    summary: 'Get all AI results with pagination, sorting, and search',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of AI results.',
    type: PaginatedAiResultsResponseDto,
  })
  async getAiResults(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiResultsQueryDto,
  ): Promise<PaginatedAiResultsResponseDto> {
    // Destructure with defaults for service call if service doesn't handle DTO directly
    const { offset, limit, order, sortBy, search } = queryDto;
    return this.aiResultsService.getAiResults(
      offset,
      limit,
      order,
      sortBy,
      search,
    );
  }

  @Get('matches')
  @ApiOperation({
    summary:
      'Get AI matches (subset of results) with pagination, sorting, and search',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of AI matches.',
    type: PaginatedAiResultsResponseDto,
  })
  async getAiMatches(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiResultsQueryDto,
  ): Promise<PaginatedAiResultsResponseDto> {
    const { offset, limit, order, sortBy, search } = queryDto;
    return this.aiResultsService.getAiMatches(
      offset,
      limit,
      order,
      sortBy,
      search,
    );
  }

  @Get('matches/count/:jobId') // Changed from 'number' to 'count' for clarity
  @ApiOperation({
    summary:
      'Get the count of AI matches for a specific job ID above a threshold',
  })
  @ApiParam({
    name: 'jobId',
    type: 'string',
    format: 'uuid',
    description: 'Job ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Number of matches.',
    type: Number,
    schema: { example: { matches: 10 } },
  })
  async getAiMatchesCountByJobId(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiMatchesCountQueryDto,
  ): Promise<{ matches: number }> {
    return this.aiResultsService.getAiMatchesCountByJobId(
      jobId,
      queryDto.threshold ?? 0.5,
    );
  }

  // Removed postAiMatchesMistake endpoint as per previous discussion

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific AI result by its ID' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Result ID',
  })
  @ApiResponse({ status: 200, description: 'The AI result.', type: AiResult })
  @ApiResponse({ status: 404, description: 'AI Result not found.' })
  async getAiResultById(
    // Renamed method for clarity
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiResult> {
    return this.aiResultsService.getAiResultById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new AI result' })
  @ApiResponse({
    status: 201,
    description: 'AI result created successfully.',
    type: AiResult,
  })
  @ApiResponse({ status: 400, description: 'Invalid input data.' })
  async createAiResult(
    @Body(ValidationPipe) createAiResultDto: CreateAiResultDto,
  ): Promise<AiResult> {
    return this.aiResultsService.createAiResult(createAiResultDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an existing AI result' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Result ID to update',
  })
  @ApiResponse({
    status: 200,
    description: 'AI result updated successfully.',
    type: AiResult,
  })
  @ApiResponse({ status: 404, description: 'AI Result not found.' })
  @ApiResponse({ status: 400, description: 'Invalid input data.' })
  async updateAiResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateAiResultDto: UpdateAiResultDto,
  ): Promise<AiResult> {
    // The old controller code `jobData.id = id;` is not needed if the DTO doesn't include 'id'
    // or if the service method `updateAiResult` takes `id` as a separate parameter.
    // Our refactored service takes `id` and the payload.
    return this.aiResultsService.updateAiResult(id, updateAiResultDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT) // Standard for successful DELETE with no body
  @ApiOperation({ summary: 'Delete an AI result by its ID' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Result ID to delete',
  })
  @ApiResponse({ status: 204, description: 'AI result deleted successfully.' })
  @ApiResponse({ status: 404, description: 'AI Result not found.' })
  async deleteAiResult(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    // Return void for 204 No Content
    await this.aiResultsService.deleteAiResult(id);
    // Original controller returned: { message: `Result with ID ${id} has been deleted` };
    // For 204, no message body is typically sent. If you want a message, use HttpCode 200.
  }
}
