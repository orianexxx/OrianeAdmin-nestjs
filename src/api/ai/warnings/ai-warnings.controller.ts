// src/ai-warnings/ai-warnings.controller.ts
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
import { AiWarningsService } from './ai-warnings.service';
import { AiWarning } from '../../../entities/ai-warnings.entity'; // Import TypeORM entity
import {
  GetAiWarningsQueryDto,
  CreateAiWarningDto,
  UpdateAiWarningDto,
  PaginatedAiWarningsResponseDto,
} from './dto/ai-warning.dto';

@ApiTags('AI Warnings') // Corrected typo from 'Warnins' to 'Warnings'
@Controller('ai-warnings')
export class AiWarningsController {
  constructor(private readonly aiWarningsService: AiWarningsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all AI warnings with pagination and search' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of AI warnings.',
    type: PaginatedAiWarningsResponseDto,
  })
  async getAiWarnings(
    // Use ValidationPipe to validate and transform query DTO
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiWarningsQueryDto,
  ): Promise<PaginatedAiWarningsResponseDto> {
    // Service method expects individual parameters
    return this.aiWarningsService.getAiWarnings(
      queryDto.offset ?? 0, // Provide default if optional in DTO and service expects it
      queryDto.limit ?? 10, // Provide default
      queryDto.search,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific AI warning by its ID' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Warning ID',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The AI warning.',
    type: AiWarning,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Warning not found.',
  })
  async getAiWarningById(
    // Renamed method from getAiWarning for clarity
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiWarning> {
    return this.aiWarningsService.getAiWarningById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new AI warning' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'AI warning created successfully.',
    type: AiWarning,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input data.',
  })
  async createAiWarning(
    @Body(ValidationPipe) createDto: CreateAiWarningDto,
  ): Promise<AiWarning> {
    return this.aiWarningsService.createAiWarning(createDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an existing AI warning' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Warning ID to update',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'AI warning updated successfully.',
    type: AiWarning,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Warning not found.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input data.',
  })
  async updateAiWarning(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateDto: UpdateAiWarningDto,
  ): Promise<AiWarning> {
    // The old controller code `jobData.id = id;` is not needed.
    // The service method `updateAiWarning` takes `id` and the payload separately.
    return this.aiWarningsService.updateAiWarning(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT) // Standard for successful DELETE with no response body
  @ApiOperation({ summary: 'Delete an AI warning by its ID' })
  @ApiParam({
    name: 'id',
    type: 'string',
    format: 'uuid',
    description: 'AI Warning ID to delete',
  })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'AI warning deleted successfully.',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'AI Warning not found.',
  })
  async deleteAiWarning(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    // Return void for 204 No Content
    await this.aiWarningsService.deleteAiWarning(id);
    // Original controller returned: { message: `Warning with ID ${id} has been deleted` };
    // For 204, no message body is typically sent. If a message is preferred, change HttpCode to 200.
  }
}
