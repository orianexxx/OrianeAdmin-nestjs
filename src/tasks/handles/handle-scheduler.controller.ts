import { Controller, Get } from '@nestjs/common';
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
}
