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
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { HandleService } from '../../api/handles/handle.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { FileLoggingInterceptor } from '../../middleware/file-logging.interceptor';

@ApiTags('Oriane Users')
@Controller('handles')
export class HandleController {
  private readonly logger = new Logger(HandleController.name);
  constructor(private readonly handleService: HandleService) {}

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
    return this.handleService.addUser(username, priority, environment);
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
    return this.handleService.addWatchedHandle(username);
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

    return this.handleService.uploadCSV(file);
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

      return await this.handleService.updateHandle(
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
    return this.handleService.deactivateHandle(id);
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
    return this.handleService.activateHandle(id);
  }

  @Get('/count-users')
  async countUsers() {
    try {
      return await this.handleService.countUsers();
    } catch (error) {
      throw new HttpException(
        `Error fetching watched content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('/count-watched')
  async countWatchedHandles() {
    try {
      return await this.handleService.countWatchedHandles();
    } catch (error) {
      throw new HttpException(
        `Error fetching watched content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('paginated')
  async listHandlesPaginated(
    @Query('environment') environment: string,
    @Query('limit') limit: string,
    @Query('prev') prev?: string,
    @Query('next') next?: string,
    @Query('search') search?: string,
    @Query('type') type?: 'users' | 'watched',
  ): Promise<{
    data: any[];
    nextCursor: string | null;
    prevCursor: string | null;
  }> {
    if (!environment) {
      throw new HttpException(
        'Environment query parameter is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const limitNumber = limit ? parseInt(limit, 10) : 50;

    return await this.handleService.listHandles(
      environment,
      limitNumber,
      prev,
      next,
      search,
      type,
    );
  }

  @Get('get')
  async getHandle(@Query('username') username: string): Promise<any[]> {
    if (!username) {
      throw new HttpException('Username is required.', HttpStatus.BAD_REQUEST);
    }

    return this.handleService.getHandle(username);
  }
}
