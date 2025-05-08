import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ContentSchedulerService } from './content-scheduler.service';

@ApiTags('Tasks')
@Controller('content-scheduler')
export class ContentSchedulerController {
  constructor(
    private readonly contentSchedulerService: ContentSchedulerService,
  ) {}

  @Get('run')
  async runContentScheduler() {
    return this.contentSchedulerService.fetchReelsForNewWatchedUsers();
  }

  @Get('run-weekly')
  async runWeeklyFetch() {
    return this.contentSchedulerService.fetchWeeklyReels();
  }
}
