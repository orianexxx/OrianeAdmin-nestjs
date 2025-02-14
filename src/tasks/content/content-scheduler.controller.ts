import { Controller, Get } from '@nestjs/common';
import { ContentSchedulerService } from './content-scheduler.service';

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
