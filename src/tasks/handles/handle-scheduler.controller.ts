import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { HandleSchedulerService } from './handle-scheduler.service';

@ApiTags('Handle Scheduler')
@Controller('handle-scheduler')
export class HandleSchedulerController {
  constructor(
    private readonly handleSchedulerService: HandleSchedulerService,
  ) {}

  @ApiOperation({ summary: 'Execute the handle scheduler' })
  @ApiResponse({
    status: 200,
    description: 'Handle scheduler executed successfully',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred while executing the scheduler',
  })
  @Get('run')
  async runScheduler(): Promise<{ message: string }> {
    await this.handleSchedulerService.scheduleHandles();
    return { message: 'Handle scheduler executed successfully' };
  }

  @ApiOperation({ summary: 'Run scraping for a single user' })
  @ApiQuery({
    name: 'username',
    description: 'The username of the user to process',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: 'User scraping executed successfully',
    schema: {
      example: { success: true, message: 'User processed successfully' },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or missing username',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred during user scraping',
  })
  @Get('run-user')
  async runUserScraping(
    @Query('username') username: string,
  ): Promise<{ success: boolean; message: string }> {
    return await this.handleSchedulerService.processSingleUser(username);
  }
}
