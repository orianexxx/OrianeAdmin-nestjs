import { Controller, Get, Post, Param, Logger, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { AcquisitionService } from './acquisition.service';

@ApiTags('Acquisition')
@ApiBearerAuth()
@Controller('acquisition')
export class AcquisitionController {
  private readonly logger = new Logger(AcquisitionController.name);

  constructor(private readonly acquisitionService: AcquisitionService) {}

  @Post('run-acquisition')
  @ApiOperation({
    summary: 'Trigger the main user acquisition process with batch processing',
  })
  @ApiQuery({
    name: 'batchSize',
    required: false,
    description:
      'Number of messages per SQS batch (default: 10, max: 10 - AWS SQS limit)',
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Acquisition process finished, returns run statistics.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during acquisition.',
  })
  async runAcquisition(@Query('batchSize') batchSize?: number) {
    this.logger.log('Received request to run main acquisition process.');
    const effectiveBatchSize = batchSize
      ? Math.min(Math.max(batchSize, 1), 10)
      : 10;
    return this.acquisitionService.runAcquisition(false, effectiveBatchSize);
  }

  @Post('run-acquisition-debug')
  @ApiOperation({
    summary:
      'Trigger acquisition process with debug logging and batch processing',
  })
  @ApiQuery({
    name: 'batchSize',
    required: false,
    description:
      'Number of messages per SQS batch (default: 10, max: 10 - AWS SQS limit)',
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Acquisition process finished with debug info.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during acquisition.',
  })
  async runAcquisitionDebug(@Query('batchSize') batchSize?: number) {
    this.logger.log(
      'Received request to run main acquisition process (debug mode).',
    );
    const effectiveBatchSize = batchSize
      ? Math.min(Math.max(batchSize, 1), 10)
      : 10;
    return this.acquisitionService.runAcquisition(true, effectiveBatchSize);
  }

  @Post('run-acquisition/:username')
  @ApiOperation({
    summary: 'Trigger acquisition process for a specific username',
  })
  @ApiParam({
    name: 'username',
    description: 'The username to process',
    type: String,
  })
  @ApiResponse({ status: 200, description: 'Acquisition for user triggered.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async runAcquisitionByUsername(@Param('username') username: string) {
    this.logger.log(
      `Received request to run acquisition for username: ${username}`,
    );
    return await this.acquisitionService.runAcquisitionByUsername(username);
  }

  @Post('run-acquisition-fast')
  @ApiOperation({
    summary:
      'Trigger ultra-fast acquisition process - loads all users in memory and sends in large batches',
    description:
      'This endpoint is optimized for maximum speed by reducing database round trips. Use with caution for very large datasets as it loads all usernames into memory.',
  })
  @ApiQuery({
    name: 'batchSize',
    required: false,
    description:
      'Number of messages per SQS batch (default: 10, max: 10 - AWS SQS limit)',
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Fast acquisition process finished, returns run statistics.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during fast acquisition.',
  })
  async runAcquisitionFast(@Query('batchSize') batchSize?: number) {
    this.logger.log('Received request to run FAST acquisition process.');
    const effectiveBatchSize = batchSize
      ? Math.min(Math.max(batchSize, 1), 10)
      : 10;
    return this.acquisitionService.runAcquisitionFast(
      false,
      effectiveBatchSize,
    );
  }

  @Post('run-acquisition-fast-debug')
  @ApiOperation({
    summary: 'Trigger ultra-fast acquisition process with debug logging',
    description:
      'This endpoint is optimized for maximum speed by reducing database round trips. Use with caution for very large datasets as it loads all usernames into memory.',
  })
  @ApiQuery({
    name: 'batchSize',
    required: false,
    description:
      'Number of messages per SQS batch (default: 10, max: 10 - AWS SQS limit)',
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Fast acquisition process finished with debug info.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during fast acquisition.',
  })
  async runAcquisitionFastDebug(@Query('batchSize') batchSize?: number) {
    this.logger.log(
      'Received request to run FAST acquisition process (debug mode).',
    );
    const effectiveBatchSize = batchSize
      ? Math.min(Math.max(batchSize, 1), 10)
      : 10;
    return this.acquisitionService.runAcquisitionFast(true, effectiveBatchSize);
  }

  @Post('run-acquisition/update-video/:videoCode')
  @ApiOperation({
    summary: 'Trigger video content update for a specific video code',
  })
  @ApiParam({
    name: 'videoCode',
    description: 'The video code to process for content update',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Video content update triggered successfully.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error.',
  })
  async runVideoContentUpdate(@Param('videoCode') videoCode: string) {
    this.logger.log(
      `Received request to run video content update for code: ${videoCode}`,
    );
    return await this.acquisitionService.runVideoContentUpdate(videoCode);
  }

  @Get('progress')
  @ApiOperation({
    summary: 'Get the current progress of the acquisition process',
  })
  @ApiResponse({
    status: 200,
    description: 'Current acquisition progress statistics.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getAcquisitionProgress() {
    this.logger.log('Received request to get acquisition progress.');
    return await this.acquisitionService.getAcquisitionProgress();
  }

  @Get('last-acquisition-timestamp')
  @ApiOperation({
    summary: 'Get the timestamp of the last completed acquisition run',
  })
  @ApiResponse({
    status: 200,
    description: 'Timestamp of the last acquisition or null.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getLastAcquisitionTimestamp() {
    this.logger.log('Received request for last acquisition timestamp.');
    return await this.acquisitionService.getLastAcquisitionTimestamp();
  }

  @Get('message-format')
  @ApiOperation({
    summary:
      'Get the current SQS message format used by the acquisition service',
  })
  @ApiResponse({
    status: 200,
    description: 'Message format documentation and example.',
  })
  async getMessageFormat() {
    this.logger.log('Received request for SQS message format.');
    return this.acquisitionService.getMessageFormat();
  }
}
