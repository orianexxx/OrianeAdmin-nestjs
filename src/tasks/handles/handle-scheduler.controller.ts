// src/modules/handle-scheduler/handle-scheduler.controller.ts (Adjust path as necessary)
import {
  Controller,
  Body,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  Post, // Consider POST for trigger actions
  ValidationPipe,
  InternalServerErrorException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { HandleSchedulerService } from './handle-scheduler.service';
import { RunUserScrapingDto } from './dto/handle-scheduler.dto'; // Import DTO

@ApiTags('Tasks - Handle Scheduler') // More specific tag
@Controller('handle-scheduler')
export class HandleSchedulerController {
  private readonly logger = new Logger(HandleSchedulerController.name);

  constructor(
    private readonly handleSchedulerService: HandleSchedulerService,
  ) {}

  // Consider making trigger endpoints POST requests as they initiate an action/process
  @Post('run-user-processing') // Changed to POST, path made more descriptive
  @ApiOperation({ summary: 'Process a single user by their username.' })
  // @ApiQuery({ name: 'username', type: String, required: true, description: 'The username to process' }) // Use ApiBody for POST
  @ApiBody({ type: RunUserScrapingDto })
  @ApiResponse({
    status: 200,
    description: 'User processing initiated and result returned.',
  })
  @ApiResponse({ status: 404, description: 'User not found by the service.' })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during processing.',
  })
  async runUserScraping(
    @Body(ValidationPipe) dto: RunUserScrapingDto, // Use DTO for body
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(`Request to process single user: ${dto.username}`);
    return await this.handleSchedulerService.processSingleUser(dto.username);
  }

  @Post('trigger-scheduled-handles') // Changed to POST
  @ApiOperation({
    summary: 'Manually trigger the processing of handles due for a check.',
  })
  @ApiResponse({
    status: 200,
    description: 'Scheduled handles processing triggered successfully.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async runScheduleHandles(): Promise<{ success: boolean; message: string }> {
    this.logger.log('Request to manually trigger scheduleHandles processing.');
    // scheduleHandles in service now returns void, so we construct the response here.
    try {
      await this.handleSchedulerService.scheduleHandles();
      return {
        success: true,
        message: 'Scheduled handles processing triggered successfully.',
      };
    } catch (error: any) {
      this.logger.error(
        `Error triggering scheduleHandles: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        error.message || 'Failed to trigger scheduled handles processing.',
      );
    }
  }

  @Post('trigger-rerun-schedule') // Changed to POST
  @ApiOperation({
    summary: 'Manually trigger the re-run schedule for unverified/error users.',
  })
  @ApiResponse({
    status: 200,
    description: 'Re-run schedule triggered successfully.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async reRunScheduleHandles(): Promise<{ success: boolean; message: string }> {
    this.logger.log('Request to manually trigger reRunSchedule processing.');
    // reRunSchedule in service now returns void
    try {
      await this.handleSchedulerService.reRunSchedule();
      return {
        success: true,
        message: 'Re-run schedule for pending users triggered successfully.',
      };
    } catch (error: any) {
      this.logger.error(
        `Error triggering reRunSchedule: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        error.message || 'Failed to trigger re-run schedule.',
      );
    }
  }

  @Post('trigger-refresh-all-handles') // Changed to POST
  @ApiOperation({
    summary:
      'Manually trigger a refresh (re-processing) of all non-deactivated handles.',
  })
  // Add @ApiQuery for batchSize, concurrentLimit, delayMs if they are to be configurable via API
  @ApiResponse({
    status: 200,
    description: 'Refresh all handles process triggered successfully.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async refreshAllHandles(): Promise<{ success: boolean; message: string }> {
    this.logger.log('Request to manually trigger refreshAllHandles.');
    // refreshAllHandles in service now returns void
    try {
      await this.handleSchedulerService.refreshAllHandles(); // Call with default parameters
      return {
        success: true,
        message: 'All handles refresh process triggered successfully.',
      };
    } catch (error: any) {
      this.logger.error(
        `Error triggering refreshAllHandles: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        error.message || 'Failed to trigger refresh all handles.',
      );
    }
  }

  @Get('refresh-progress')
  @ApiOperation({ summary: 'Get the progress of the handle refresh process.' })
  @ApiResponse({
    status: 200,
    description: 'Current refresh progress statistics.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async refreshAllHandlesProgress() {
    this.logger.log('Request to get refreshAllHandles progress.');
    // try-catch already in original, kept for consistency, though service should throw HttpExceptions
    try {
      return await this.handleSchedulerService.refreshAllHandlesProgress();
    } catch (error: any) {
      this.logger.error(
        `Error fetching refreshAllHandlesProgress: ${error.message}`,
        error.stack,
      );
      // If service throws NestJS HttpException, it will propagate.
      // If it throws generic Error, this catch block handles it.
      throw new HttpException(
        error.message || 'Failed to get refresh handles progress',
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // The handleCron() method from the service is typically not exposed as an HTTP endpoint.
  // It's usually decorated with @Cron() from @nestjs/schedule and run automatically by the scheduler.
  // If you need a way to test it or trigger it manually for dev purposes, you could create a
  // separate, perhaps admin-only, endpoint that calls it.
}
