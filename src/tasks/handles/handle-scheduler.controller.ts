import {
  Controller,
  Get,
  Query,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { HandleSchedulerService } from './handle-scheduler.service';

@ApiTags('Tasks')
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

  @Get('run-schedule')
  async runScheduleHandles(): Promise<{ success: boolean; message: string }> {
    await this.handleSchedulerService.scheduleHandles();
    return {
      success: true,
      message: 'Scheduled handles processing triggered manually.',
    };
  }

  @Get('rerun-schedule')
  async reRunScheduleHandles(): Promise<{ success: boolean; message: string }> {
    await this.handleSchedulerService.reRunSchedule();
    return {
      success: true,
      message: 'Scheduled handles processing triggered manually.',
    };
  }

  @Get('refresh-handles')
  async refreshHandles(): Promise<{ success: boolean; message: string }> {
    await this.handleSchedulerService.refreshAllHandles();
    return {
      success: true,
      message: 'Handles refreshed successfully.',
    };
  }

  @Get('refresh-progress')
  async refreshAllHandlesProgress() {
    try {
      const result =
        await this.handleSchedulerService.refreshAllHandlesProgress();
      return result;
    } catch (error) {
      throw new HttpException(
        error.message || 'Failed to refresh handles progress',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
