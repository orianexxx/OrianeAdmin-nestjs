import { Controller, Post } from '@nestjs/common';
import { LogoutService } from './logout.service';

@Controller('api/auth/logout')
export class LogoutController {
  constructor(private readonly logoutService: LogoutService) {}

  @Post()
  async logout() {
    return await this.logoutService.logout();
  }
}
