import { Controller, Get, Logger, Param } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FramesExtractionService } from './frames.service';

@ApiTags('Extraction - Frames')
@ApiBearerAuth()
@Controller('extraction')
export class FramesExtractionController {
  private readonly logger = new Logger(FramesExtractionController.name);

  constructor(
    private readonly framesExtractionService: FramesExtractionService,
  ) {}

  /**
   * Triggers frame extraction jobs for all eligible insta_content rows.
   */
  @Get('frames/run/all')
  @ApiOperation({
    summary: 'Trigger frame extraction for all eligible content.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Batch frame extraction process initiated. Returns statistics.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during the process.',
  })
  async extractAllFrames() {
    this.logger.log(
      'Request received to run frame extraction for all eligible content.',
    );
    return await this.framesExtractionService.extractAllFrames();
  }

  /**
   * Triggers frame extraction for a single piece of content by its code.
   */
  @Get('frames/run/:code')
  @ApiOperation({
    summary: 'Trigger frame extraction for a single content item by its code.',
  })
  @ApiParam({
    name: 'code',
    description: 'The unique code of the content item.',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description:
      'Frame extraction process for the code initiated or status returned.',
  })
  @ApiResponse({
    status: 404,
    description: 'Content with the given code not found.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async extractFramesByCode(@Param('code') code: string) {
    this.logger.log(
      `Request received to run frame extraction for code: ${code}`,
    );
    return await this.framesExtractionService.extractFramesByCode(code);
  }

  /**
   * Returns the overall extraction progress statistics.
   */
  @Get('frames/progress')
  @ApiOperation({
    summary:
      'Get overall content processing progress (download, extraction, embedding).',
  })
  @ApiResponse({
    status: 200,
    description: 'Current processing progress statistics.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getExtractionProgress() {
    this.logger.log('Request received to get extraction progress.');
    return await this.framesExtractionService.getExtractionProgress();
  }

  /**
   * Checks if frames for the given code have already been extracted.
   * Returns true if is_extracted is true, false otherwise.
   */
  @Get('frames/verify-extraction/:code')
  @ApiOperation({
    summary:
      'Verify if frames for a specific content item (by code) have been extracted.',
  })
  @ApiParam({
    name: 'code',
    description: 'The unique code of the content item.',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Returns true if extracted, false otherwise.',
    type: Boolean,
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async verifyExtractionByCode(@Param('code') code: string) {
    this.logger.log(
      `Request received to verify frame extraction status for code: ${code}`,
    );
    return await this.framesExtractionService.verifyExtractionByCode(code);
  }

  /**
   * Gets the timestamp of the last frame extraction process.
   */
  @Get('frames/last-extraction-timestamp')
  @ApiOperation({
    summary:
      'Get the timestamp of the last completed frame extraction process.',
  })
  @ApiResponse({
    status: 200,
    description: 'Timestamp of the last extraction or null.',
    type: String,
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getLastExtractionTimestamp() {
    this.logger.log('Request received for last frame extraction timestamp.');
    return await this.framesExtractionService.getLastExtractionTimestamp();
  }
}
