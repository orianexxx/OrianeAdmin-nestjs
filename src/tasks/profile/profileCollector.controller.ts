import { Controller, Post, Query, Body } from '@nestjs/common';
import { ProfileCollectorService } from './profileCollector.service';

@Controller('profiles')
export class ProfileCollectorController {
  constructor(
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}

  @Post('collect')
  async collectProfile(
    @Query('username') username: string,
    @Body('is_protected') isProtected: boolean,
  ) {
    return this.profileCollectorService.collectProfile(username, isProtected);
  }
}
