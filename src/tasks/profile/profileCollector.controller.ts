import { Controller, Post, Query } from '@nestjs/common';
import { ProfileCollectorService } from './profileCollector.service';

@Controller('profiles')
export class ProfileCollectorController {
  constructor(
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}
  @Post('collect')
  async collectUserProfile(@Query('username') username: string) {
    return this.profileCollectorService.collectProfile(username);
  }
}
