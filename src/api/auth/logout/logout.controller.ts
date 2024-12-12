import { Controller, Post } from '@nestjs/common';
import { LogoutService } from './logout.service';

@Controller('api/auth')
export class LogoutController {
  constructor(private readonly logoutService: LogoutService) {}

  @Post('logout')
  async logout() {
    try {
      await this.logoutService.logout();
      return {
        message: 'Logout successful',
      };
    } catch (error) {
      return {
        message: 'Logout failed',
        error: error.message,
      };
    }
  }
}
