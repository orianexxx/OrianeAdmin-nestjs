// src/modules/handles/handles.controller.ts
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
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiConsumes,
  ApiParam,
} from '@nestjs/swagger';
import { HandlesService } from './handles.service';
import { FileLoggingInterceptor } from '../../interceptors/file-logging.interceptor'; // Assuming path is correct
import { type ApiFilter } from '../../utils/api'; // Assuming path is correct
import { OrianeUser } from '../../entities/oriane-user.entity'; // For response types
import {
  AddUserDto,
  AddWatchedHandleDto,
  UpdateHandlePayloadDto, // Using this for the 'updates' part of the body
  DeactivateHandleDto,
  ActivateHandleDto,
  GetHandlesQueryDto,
  GetVideoCodesQueryDto,
  GetAllVideoCodesQueryDto,
} from './dto/handle.dto';

@ApiTags('Handles')
@Controller('handles')
export class HandlesController {
  private readonly logger = new Logger(HandlesController.name);
  constructor(private readonly handlesService: HandlesService) {}

  @Post('add-user')
  @ApiOperation({ summary: 'Add a new Oriane user (typically a creator)' })
  @ApiResponse({
    status: 201,
    description: 'User successfully added.',
    type: OrianeUser,
  }) // Assuming service returns OrianeUser
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiResponse({ status: 409, description: 'User already exists.' })
  async addUser(@Body(ValidationPipe) addUserDto: AddUserDto): Promise<any> {
    // Return type can be more specific
    return this.handlesService.addUser(
      addUserDto.username,
      addUserDto.priority,
      addUserDto.environment,
    );
  }

  @Post('add-watched')
  @ApiOperation({ summary: 'Add a new watched handle' })
  @ApiResponse({
    status: 201,
    description: 'Watched handle successfully added.',
    type: OrianeUser,
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiResponse({ status: 409, description: 'User already exists.' })
  async addWatchedHandle(
    @Body(ValidationPipe) addWatchedDto: AddWatchedHandleDto,
  ): Promise<any> {
    return this.handlesService.addWatchedHandle(addWatchedDto.username);
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload a CSV file with usernames to add as watched handles',
  })
  @ApiConsumes('multipart/form-data') // Important for file uploads
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary', // Swagger type for files
        },
      },
      required: ['file'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'CSV received and processing started in background.',
  })
  @ApiResponse({
    status: 400,
    description: 'No file uploaded or invalid file.',
  })
  @UseInterceptors(FileInterceptor('file'), FileLoggingInterceptor) // 'file' must match the key in form-data
  async uploadCSV(@UploadedFile() file: Express.Multer.File): Promise<any> {
    this.logger.log(
      `Received file in controller: ${file?.originalname || 'No file received'}`,
    );
    if (!file) {
      this.logger.error('No file uploaded by client');
      throw new BadRequestException('No file uploaded.'); // Use NestJS specific exception
    }
    return this.handlesService.uploadCSV(file);
  }

  @Patch('update') // Changed from @Patch('update') as username is key
  @ApiOperation({ summary: 'Update an existing handle' })
  @ApiResponse({
    status: 200,
    description: 'Handle successfully updated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: 404, description: 'User not found.' })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiBody({
    // Define the body for Swagger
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
    @Body('updates', ValidationPipe) updates: UpdateHandlePayloadDto, // Use DTO for updates
  ): Promise<any> {
    // The service method 'updateHandle' expects a specific structure for 'updates'.
    // The original controller directly passed 'updates' and added some default fields.
    // We'll let the service handle the merging logic.
    return this.handlesService.updateHandle(currentUsername, updates);
  }

  @Patch('deactivate') // Changed from POST to PATCH for partial update
  @ApiOperation({ summary: 'Deactivate a handle by username' })
  @ApiResponse({
    status: 200,
    description: 'Handle successfully deactivated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: 404, description: 'User not found.' })
  async deactivateHandle(
    @Body(ValidationPipe) dto: DeactivateHandleDto,
  ): Promise<any> {
    return this.handlesService.deactivateHandle(dto.username);
  }

  @Patch('activate') // Changed from POST to PATCH
  @ApiOperation({ summary: 'Activate a handle by username' })
  @ApiResponse({
    status: 200,
    description: 'Handle successfully activated.',
    type: OrianeUser,
  })
  @ApiResponse({ status: 404, description: 'User not found.' })
  async activateHandle(
    @Body(ValidationPipe) dto: ActivateHandleDto,
  ): Promise<any> {
    return this.handlesService.activateHandle(dto.username);
  }

  @Get('all') // Changed path from 'get' for clarity
  @ApiOperation({
    summary: 'Get handles with pagination, filtering, and search',
  })
  @ApiResponse({ status: 200, description: 'Handles retrieved successfully.' }) // Add specific response DTO later
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getHandles(
    // Renamed from getHandle
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetHandlesQueryDto,
  ): Promise<{ data: OrianeUser[]; total: number }> {
    // Use OrianeUser entity for data type
    // The 'filters' property in queryDto might be a JSON string.
    // The service needs to handle parsing it if it's a string.
    let parsedFilters: ApiFilter[] | undefined = undefined;
    if (queryDto.filters) {
      try {
        parsedFilters = JSON.parse(queryDto.filters);
        // Add more validation for ApiFilter structure if needed
      } catch (e: any) {
        this.logger.error('Error parsing filters:', e.message);
        // Optionally throw BadRequestException or proceed with undefined filters
      }
    }

    return this.handlesService.getHandles(
      queryDto.environment!, // Use ! if DTO has default and service requires it
      queryDto.user_type!,
      queryDto.offset!,
      queryDto.limit!,
      queryDto.search,
      parsedFilters, // Pass the parsed filters
    );
  }

  @Get(':username') // Changed path from 'get/username' to a more RESTful path parameter
  @ApiOperation({ summary: 'Get a specific handle by username' })
  @ApiParam({
    name: 'username',
    description: 'Username of the handle to retrieve',
  })
  @ApiResponse({
    status: 200,
    description: 'Handle retrieved successfully.',
    type: OrianeUser,
  })
  @ApiResponse({ status: 404, description: 'User not found.' })
  async getHandleByUsername(
    @Param('username') username: string,
  ): Promise<OrianeUser> {
    // Return type OrianeUser
    return this.handlesService.getHandleByUsername(username);
  }

  @Get('video-codes-by-username')
  @ApiOperation({ summary: 'Get video codes grouped by usernames' })
  @ApiResponse({
    status: 200,
    description: 'Video codes retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getHandlesVideoCodes(
    @Query(ValidationPipe) queryDto: GetVideoCodesQueryDto,
  ): Promise<{
    data: { username: string; video_codes: string[] }[];
    total: number;
  }> {
    return this.handlesService.getVideoCodesByUsername(
      queryDto.user_type,
      queryDto.offset ?? 0,
      queryDto.limit ?? 500, // Original controller had default 500 here
      queryDto.search,
    );
  }

  @Get('all-video-codes')
  @ApiOperation({ summary: 'Get all video codes for a specific user type' })
  @ApiResponse({
    status: 200,
    description: 'List of all video codes.',
    type: [String],
  })
  @ApiResponse({ status: 400, description: 'Invalid user_type.' })
  async getAllVideoCodes(
    @Query(ValidationPipe) queryDto: GetAllVideoCodesQueryDto,
  ) {
    return this.handlesService.getAllVideoCodes(queryDto.user_type);
  }
}
