import { Controller, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProfileCollectorService } from './profileCollector.service';

@ApiTags('Tasks')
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
