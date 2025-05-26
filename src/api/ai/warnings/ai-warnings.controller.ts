import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  ValidationPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AiWarningsService } from './ai-warnings.service';
import { AiWarning } from '../../../entities/ai-warnings.entity';
import {
  GetAiWarningsQueryDto,
  CreateAiWarningDto,
  UpdateAiWarningDto,
  PaginatedAiWarningsResponseDto,
} from './dto/ai-warning.dto';

@ApiTags('AI Warnings')
@ApiBearerAuth()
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
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetAiWarningsQueryDto,
  ): Promise<PaginatedAiWarningsResponseDto> {
    return this.aiWarningsService.getAiWarnings(
      queryDto.offset ?? 0,
      queryDto.limit ?? 10,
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
    return this.aiWarningsService.updateAiWarning(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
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
    await this.aiWarningsService.deleteAiWarning(id);
  }
}
