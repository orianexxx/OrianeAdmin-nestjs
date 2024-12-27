import {
  Controller,
  Delete,
  Req,
  UnauthorizedException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { LogoutService } from './logout.service';

@ApiTags('Authentication')
@Controller('api/auth')
export class LogoutController {
  constructor(private readonly logoutService: LogoutService) {}

  @ApiOperation({
    summary: 'Log out user',
    description: 'Logs out the current user by invalidating the session.',
  })
  @ApiResponse({
    status: 200,
    description: 'User successfully logged out.',
    schema: {
      example: {
        message: 'User successfully logged out.',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token is missing or invalid.',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred during logout.',
  })
  @Delete('logout')
  async logout(@Req() req: any) {
    try {
      const accessToken = req.headers.authorization?.split(' ')[1];
      if (!accessToken) {
        throw new UnauthorizedException('Token is missing');
      }

      return this.logoutService.logout();
    } catch (error) {
      console.error('Error during logout:', error.message);
      throw new HttpException(
        'An error occurred during logout',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
