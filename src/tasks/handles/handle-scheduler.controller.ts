import { Controller, Get, Query } from '@nestjs/common';
import { HandleSchedulerService } from './handle-scheduler.service';

@Controller('handle-scheduler')
export class HandleSchedulerController {
  constructor(
    private readonly handleSchedulerService: HandleSchedulerService,
  ) {}
  @Get('run-user')
  async runUserScraping(
    @Query('username') username: string,
  ): Promise<{ success: boolean; message: string }> {
    return await this.handleSchedulerService.processSingleUser(username);
  }
}
