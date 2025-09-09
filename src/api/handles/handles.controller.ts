import {
  Controller,
  Query,
  Post,
  Body,
  Get,
  Patch,
  UseInterceptors,
  UploadedFile,
  Logger,
  BadRequestException,
  ValidationPipe,
  Param,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiConsumes,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { HandlesService } from './handles.service';
import { FileLoggingInterceptor } from '../../interceptors/file-logging.interceptor';
import { type ApiFilter } from '../../utils/api';
import { OrianeUser } from '../../entities/oriane-user.entity';
import {
  AddUserDto,
  AddWatchedHandleDto,
  UpdateHandlePayloadDto,
  DeactivateHandleDto,
  ActivateHandleDto,
  GetHandlesQueryDto,
  GetVideoCodesQueryDto,
  GetAllVideoCodesQueryDto,
} from './dto/handle.dto';

@ApiTags('Handles')
@ApiBearerAuth()
@Controller('handles')
export class HandlesController {
  private readonly logger = new Logger(HandlesController.name);
  constructor(private readonly handlesService: HandlesService) {}

  @Post('add-user')
  @ApiOperation({ summary: 'Add a new Oriane user (typically a creator)' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'User successfully added.',
    type: OrianeUser,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'User already exists.',
  })
  async addUser(@Body(ValidationPipe) addUserDto: AddUserDto): Promise<any> {
    // TODO: Consider if the service should return the full OrianeUser entity or a specific response DTO.
    return this.handlesService.addUser(
      addUserDto.username,
      addUserDto.priority,
      addUserDto.environment,
    );
  }

  @Post('add-watched')
  @ApiOperation({ summary: 'Add a new watched handle' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Watched handle successfully added.',
    type: OrianeUser,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'User already exists.',
  })
  async addWatchedHandle(
    @Body(ValidationPipe) addWatchedDto: AddWatchedHandleDto,
  ): Promise<any> {
    // TODO: Consider if the service should return the full OrianeUser entity or a specific response DTO.
    return this.handlesService.addWatchedHandle(addWatchedDto.username);
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload a CSV file with usernames to add as watched handles',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'CSV received and processing started in background.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'No file uploaded or invalid file.',
  })
  @UseInterceptors(FileInterceptor('file'), FileLoggingInterceptor)
  async uploadCSV(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(
      `Received file in controller: ${file?.originalname || 'No file received'}`,
    );
    if (!file) {
      this.logger.error('No file uploaded by client');
      throw new BadRequestException('No file uploaded.');
    }
    return this.handlesService.uploadCSV(file);
  }

  @Post('test-sqs')
  @ApiOperation({ summary: 'Test SQS connection' })
  async testSqs(): Promise<{ success: boolean; message: string }> {
    this.logger.log('Testing SQS connection...');
    try {
      await this.handlesService.testSqsConnection();
      return { success: true, message: 'SQS connection test successful' };
    } catch (error: any) {
      this.logger.error('SQS connection test failed:', error);
      return { success: false, message: `SQS connection test failed: ${error.message}` };
    }
  }

  @Patch('update')
  @ApiOperation({ summary: 'Update an existing handle' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Handle successfully updated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found.' })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        currentUsername: { type: 'string', example: 'old_username' },
        updates: {
          type: 'object',
          properties: {
            username: {
              type: 'string',
              example: 'new_username',
              nullable: true,
            },
            priority: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
              nullable: true,
            },
            isCreator: { type: 'boolean', nullable: true },
            isWatched: { type: 'boolean', nullable: true },
          },
        },
      },
      required: ['currentUsername', 'updates'],
    },
  })
  async updateHandle(
    @Body('currentUsername') currentUsername: string,
    @Body('updates', ValidationPipe) updates: UpdateHandlePayloadDto,
  ): Promise<any> {
    // TODO: Consider if the service should return the full OrianeUser entity or a specific response DTO.
    return this.handlesService.updateHandle(currentUsername, updates);
  }

  @Patch('deactivate')
  @ApiOperation({ summary: 'Deactivate a handle by username' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Handle successfully deactivated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found.' })
  async deactivateHandle(
    @Body(ValidationPipe) dto: DeactivateHandleDto,
  ): Promise<OrianeUser> {
    // TODO: Consider if the service should return the full OrianeUser entity or a specific response DTO.
    return this.handlesService.deactivateHandle(dto.username);
  }

  @Patch('activate')
  @ApiOperation({ summary: 'Activate a handle by username' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Handle successfully activated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found.' })
  async activateHandle(
    @Body(ValidationPipe) dto: ActivateHandleDto,
  ): Promise<OrianeUser> {
    // TODO: Consider if the service should return the full OrianeUser entity or a specific response DTO.
    return this.handlesService.activateHandle(dto.username);
  }

  @Get('all')
  @ApiOperation({
    summary: 'Get handles with pagination, filtering, and search',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Handles retrieved successfully.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  async getHandles(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetHandlesQueryDto,
  ): Promise<{ data: OrianeUser[]; total: number }> {
    let parsedFilters: ApiFilter[] | undefined = undefined;
    if (queryDto.filters) {
      try {
        parsedFilters = JSON.parse(queryDto.filters);
        // TODO: Add more validation for ApiFilter structure if needed (e.g., using a DTO for ApiFilter items)
      } catch (e: any) {
        this.logger.warn(
          `Could not parse 'filters' query parameter: ${queryDto.filters}. Error: ${e.message}`,
        );
      }
    }
    return this.handlesService.getHandles(
      queryDto.environment || '',
      queryDto.user_type!,
      queryDto.offset!,
      queryDto.limit!,
      queryDto.search,
      parsedFilters,
    );
  }

  @Get(':username')
  @ApiOperation({ summary: 'Get a specific handle by username' })
  @ApiParam({
    name: 'username',
    description: 'Username of the handle to retrieve',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Handle retrieved successfully.',
    type: OrianeUser,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found.' })
  async getHandleByUsername(
    @Param('username') username: string,
  ): Promise<OrianeUser> {
    return this.handlesService.getHandleByUsername(username);
  }

  @Get('video-codes-by-username')
  @ApiOperation({ summary: 'Get video codes grouped by usernames' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Video codes retrieved successfully.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input.',
  })
  async getHandlesVideoCodes(
    @Query(ValidationPipe) queryDto: GetVideoCodesQueryDto,
  ): Promise<{
    data: { username: string; video_codes: string[] }[];
    total: number;
  }> {
    return this.handlesService.getVideoCodesByUsername(
      queryDto.user_type,
      queryDto.offset ?? 0,
      queryDto.limit ?? 500,
      queryDto.search,
    );
  }

  @Get('all-video-codes')
  @ApiOperation({ summary: 'Get all video codes for a specific user type' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of all video codes.',
    type: [String],
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid user_type.',
  })
  async getAllVideoCodes(
    @Query(ValidationPipe) queryDto: GetAllVideoCodesQueryDto,
  ): Promise<string[]> {
    return this.handlesService.getAllVideoCodes(queryDto.user_type);
  }
}
