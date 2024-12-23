import { Controller, Get, Query } from '@nestjs/common';
import { HandleSchedulerService } from './handle-scheduler.service';

@Controller('handle-scheduler')
export class HandleSchedulerController {
  constructor(
    private readonly handleSchedulerService: HandleSchedulerService,
  ) {}

  @Get('run')
  async runScheduler(): Promise<{ message: string }> {
    await this.handleSchedulerService.scheduleHandles();
    return { message: 'Handle scheduler executed successfully' };
  }
  @Get('run-user')
  async runUserScraping(
    @Query('username') username: string,
  ): Promise<{ message: string }> {
    await this.handleSchedulerService.processSingleUser(username);
    return { message: `Scraping for ${username} executed successfully` };
  }
}
