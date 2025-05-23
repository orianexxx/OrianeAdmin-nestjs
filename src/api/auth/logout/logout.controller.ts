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
@Controller('auth')
export class LogoutController {
  constructor(private readonly logoutService: LogoutService) {}

  @ApiOperation({
    summary: 'Log out user',
    description: 'Logs out the current user by signing them out of Cognito.',
  })
  @ApiResponse({ status: 200, description: 'User successfully logged out.' })
  @ApiResponse({ status: 401, description: 'Token is missing or invalid.' })
  @ApiResponse({ status: 500, description: 'An error occurred during logout.' })
  @Delete('logout')
  async logout(@Req() req: any) {
    try {
      const token = req.headers.authorization?.split(' ')[1];
      if (!token) {
        throw new UnauthorizedException('Token is missing');
      }

      const email = this.extractEmailFromToken(token); // O ajusta si ya lo tienes en req.user
      await this.logoutService.logout(email);

      return { message: 'User successfully logged out.' };
    } catch (error) {
      console.error('Error during logout:', error.message);
      throw new HttpException(
        'An error occurred during logout',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private extractEmailFromToken(token: string): string {
    try {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64').toString(),
      );
      return payload.email || payload.username || payload.sub;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
