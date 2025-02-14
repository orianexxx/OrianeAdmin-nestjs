import {
  Controller,
  Query,
  Post,
  Body,
  Get,
  Patch,
  HttpException,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { HandleService } from '../../api/handles/handle.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';

@ApiTags('Oriane Users')
@Controller('handles')
export class HandleController {
  constructor(private readonly handleService: HandleService) {}

  @Post('add')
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
      required: [
        'username',
        'check_frequency',
        'priority',
        'environment',
        'is_creator',
      ],
    },
  })
  async addHandle(
    @Body('username') username: string,
    @Body('check_frequency') checkFrequency: number,
    @Body('priority') priority: string,
    @Body('environment') environment: string,
    @Body('is_creator') isCreator: boolean,
    @Body('is_watched') isWatched: boolean,
  ): Promise<any> {
    if (!isCreator && !isWatched) {
      throw new BadRequestException(
        'Handle must be a creator, watched, or both.',
      );
    }

    return this.handleService.addHandle(
      username,
      checkFrequency,
      priority,
      environment,
      isCreator,
      isWatched,
    );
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

  @Get('list')
  @ApiOperation({ summary: 'List all handles' })
  @ApiResponse({
    status: 200,
    description: 'Return a list of handles.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          username: { type: 'string', example: 'john_doe' },
          priority: { type: 'string', example: 'low' },
          environment: { type: 'string', example: 'production' },
          is_creator: { type: 'boolean', example: true },
        },
      },
    },
  })
  async listHandles(@Query('environment') environment: string): Promise<any[]> {
    if (!environment) {
      throw new HttpException(
        'Environment query parameter is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.handleService.listHandles(environment);
  }

  @Get('get')
  async getHandle(@Query('username') username: string): Promise<any[]> {
    if (!username) {
      throw new HttpException('Username is required.', HttpStatus.BAD_REQUEST);
    }

    return this.handleService.getHandle(username);
  }
}
