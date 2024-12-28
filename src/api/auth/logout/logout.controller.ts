import { Controller, Delete, Req, UnauthorizedException } from '@nestjs/common';
import { LogoutService } from './logout.service';

@Controller('api/auth')
export class LogoutController {
  constructor(private readonly logoutService: LogoutService) {}

  @Delete('logout')
  async logout(@Req() req: any) {
    const accessToken = req.headers.authorization?.split(' ')[1];
    if (!accessToken) {
      throw new UnauthorizedException('Token is missing');
    }

    return this.logoutService.logout();
  }
}
