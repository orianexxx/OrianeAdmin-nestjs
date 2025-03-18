import {
  Controller,
  Query,
  Post,
  Body,
  Get,
  Patch,
  HttpException,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { HandlesService } from './handles.service';
import { FileLoggingInterceptor } from '../../middleware/file-logging.interceptor';
import { type ApiFilter } from '../../utils/api';

@ApiTags('Oriane Users')
@Controller('handles')
export class HandlesController {
  private readonly logger = new Logger(HandlesController.name);
  constructor(private readonly handlesService: HandlesService) {}

  @Post('add-user')
  @ApiOperation({ summary: 'Add a new user' })
  @ApiResponse({ status: 201, description: 'User successfully added.' })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        username: { type: 'string', example: 'john_doe' },
        checkFrequency: { type: 'number', example: 60 },
        priority: { type: 'string', example: 'low' },
        environment: { type: 'string', example: 'production' },
        is_creator: { type: 'boolean', example: true },
      },
      required: ['username', 'priority', 'environment'],
    },
  })
  async addUser(
    @Body('username') username: string,
    @Body('priority') priority: string,
    @Body('environment') environment: string,
  ): Promise<any> {
    return this.handlesService.addUser(username, priority, environment);
  }
  @Post('add-watched')
  @ApiOperation({ summary: 'Add a new user' })
  @ApiResponse({ status: 201, description: 'User successfully added.' })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        username: { type: 'string', example: 'john_doe' },
      },
      required: ['username', 'priority', 'environment'],
    },
  })
  async addWatchedHandle(@Body('username') username: string): Promise<any> {
    return this.handlesService.addWatchedHandle(username);
  }
  @Post('upload')
  @ApiOperation({ summary: 'Upload a CSV file with usernames' })
  @ApiResponse({
    status: 200,
    description: 'CSV successfully processed.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid file or processing error.',
  })
  @UseInterceptors(FileInterceptor('file'), FileLoggingInterceptor)
  async uploadCSV(@UploadedFile() file: Express.Multer.File): Promise<any> {
    this.logger.log(
      `📥 Received file in controller: ${file?.originalname || 'No file received'}`,
    );

    if (!file) {
      this.logger.error('❌ No file uploaded');
      throw new HttpException('No file uploaded', HttpStatus.BAD_REQUEST);
    }

    return this.handlesService.uploadCSV(file);
  }

  @Patch('update')
  @ApiOperation({ summary: 'Update a handle' })
  @ApiResponse({ status: 200, description: 'Handle successfully updated.' })
  @ApiResponse({ status: 400, description: 'Invalid input or user not found.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        currentUsername: { type: 'string', example: 'john_doe' },
        updates: {
          type: 'object',
          properties: {
            username: { type: 'string', example: 'new_username' },
            checkFrequency: { type: 'number', example: 43200 },
            priority: { type: 'string', example: 'medium' },
            isCreator: { type: 'boolean', example: false },
          },
        },
      },
      required: ['currentUsername', 'updates'],
    },
  })
  async updateHandle(
    @Body('currentUsername') currentUsername: string,
    @Body('updates')
    updates: {
      username?: string;
      check_frequency?: number;
      priority?: string;
      is_creator?: boolean;
      is_watched?: boolean;
    },
  ): Promise<any> {
    try {
      const updatedData = {
        ...updates,
        account_status: 'Unchecked',
        state_error: false,
        error_message: '',
      };

      return await this.handlesService.updateHandle(
        currentUsername,
        updatedData,
      );
    } catch (error) {
      console.error('Error durante la actualización:', error);
      throw new HttpException(
        'An unexpected error occurred on the server.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Patch('deactivate')
  @ApiOperation({ summary: 'Deactivate a handle' })
  @ApiResponse({
    status: 200,
    description: 'Handle status updated successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12345' },
        is_deactivated: { type: 'boolean', example: true },
      },
      required: ['id', 'is_deactivated'],
    },
  })
  async deactivateHandle(@Body('id') id: string): Promise<any> {
    return this.handlesService.deactivateHandle(id);
  }

  @Patch('activate')
  @ApiOperation({ summary: 'Activate a handle' })
  @ApiResponse({
    status: 200,
    description: 'Handle status updated successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '12345' },
        is_deactivated: { type: 'boolean', example: true },
      },
      required: ['id', 'is_deactivated'],
    },
  })
  async activateHandle(@Body('id') id: string): Promise<any> {
    return this.handlesService.activateHandle(id);
  }

  @Get('get')
  @ApiOperation({ summary: 'Get handles with pagination' })
  @ApiResponse({ status: 200, description: 'Handles retrieved successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getHandle(
    @Query('environment') environment: string = 'dev',
    @Query('user_type') user_type: 'users' | 'watched' = 'users',
    @Query('offset') offset: number = 0,
    @Query('limit') limit: number = 50,
    @Query('search') search?: string,
    @Query('filters') filters?: ApiFilter[],
  ): Promise<{ data: any[]; total: number }> {
    if (!environment) {
      throw new HttpException(
        'Environment is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.handlesService.getHandle(
      environment,
      user_type,
      +offset,
      +limit,
      search,
      filters,
    );
  }

  @Get('get/username')
  @ApiOperation({ summary: 'Get handles with pagination' })
  @ApiResponse({ status: 200, description: 'Handles retrieved successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getHandleByUsername(
    @Query('username') username: string,
  ): Promise<any[]> {
    if (!username) {
      throw new HttpException('Username is required.', HttpStatus.BAD_REQUEST);
    }
    return this.handlesService.getHandleByUsername(username);
  }

  @Get('video-codes-by-username')
  @ApiOperation({ summary: 'Get video codes by usernames' })
  @ApiResponse({
    status: 200,
    description: 'Handles with video counts retrieved successfully.',
  })
  @ApiResponse({ status: 400, description: 'Invalid input.' })
  async getHandlesVideoCodes(
    @Query('user_type') user_type: 'users' | 'watched',
    @Query('offset') offset: string,
    @Query('limit') limit: string,
    @Query('search') search?: string,
  ): Promise<{
    data: { username: string; video_codes: string[] }[];
    total: number;
  }> {
    const parsedOffset = parseInt(offset, 10) || 0;
    const parsedLimit = parseInt(limit, 10) || 500;
    if (!user_type || (user_type !== 'users' && user_type !== 'watched')) {
      throw new BadRequestException(
        'Invalid user_type. Must be "users" or "watched".',
      );
    }
    return this.handlesService.getVideoCodesByUsername(
      user_type,
      parsedOffset,
      parsedLimit,
      search,
    );
  }

  @Get('all-video-codes')
  async getAllVideoCodes(@Query('user_type') user_type: 'users' | 'watched') {
    if (!user_type || (user_type !== 'users' && user_type !== 'watched')) {
      throw new BadRequestException(
        'Invalid user_type. Must be "users" or "watched".',
      );
    }
    return await this.handlesService.getAllVideoCodes(user_type);
  }
}
