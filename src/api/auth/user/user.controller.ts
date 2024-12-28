import {
  Controller,
  Get,
  Req,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { SupabaseService } from '../../../database/supabase.service';

@ApiTags('Authentication')
@Controller('api/auth')
export class UserController {
  constructor(private readonly supabaseService: SupabaseService) { }

  @ApiOperation({
    summary: 'Get current user',
    description: 'Fetches the current user based on the authorization token.',
  })
  @ApiResponse({
    status: 200,
    description: 'User details retrieved successfully.',
    schema: {
      example: {
        id: '12345',
        email: 'user@example.com',
        role: 'authenticated',
        created_at: '2023-12-01T12:00:00Z',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Authorization token missing or invalid.',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred while fetching user details.',
  })
  @Get('user')
  async getCurrentUser(@Req() req: Request) {
    try {
      const authHeader = req.headers['authorization'];
      if (!authHeader) {
        throw new HttpException(
          'Authorization header is missing',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const token = authHeader.split(' ')[1];
      if (!token) {
        throw new HttpException(
          'Token is missing in the authorization header',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const supabase = this.supabaseService.getClient();
      const { data, error } = await supabase.auth.getUser(token);

      if (error) {
        throw new HttpException(
          `Error fetching user: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return data.user;
    } catch (error) {
      console.error('Error in getCurrentUser:', error.message);
      throw new HttpException(
        error.message || 'An unexpected error occurred',
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
