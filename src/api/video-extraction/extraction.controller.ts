import { Controller, Get, Logger, Param } from '@nestjs/common';
import { ExtractionService } from './extraction.service';

@Controller('video-extraction')
export class ExtractionController {
  private readonly logger = new Logger(ExtractionController.name);

  constructor(private readonly extractionService: ExtractionService) {}

  /*
   * Checks if the given code has already been extracted.
   * Returns true if is_extracted is true, false otherwise.
   */
  @Get('verify-extraction/:code')
  async verifyExtractionByCode(@Param('code') code: string) {
    return await this.extractionService.verifyExtractionByCode(code);
  }

  /*
   * Sends a single message to SQS for the provided code.
   */
  @Get('run-extraction/code/:code')
  async extractFramesByCode(@Param('code') code: string) {
    return await this.extractionService.extractFramesByCode(code);
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for the provided code.
   */
  @Get('run-extraction/code/:code/progress')
  async getExtractFramesByCodeProgress(@Param('code') code: string) {
    return await this.extractionService.getExtractFramesByCodeProgress(code);
  }

  /*
   * Returns the progress state of the extraction for a given shortcode.
   */
  @Get('run-extraction/code/:code/state')
  async getExtractFramesByCodeState(@Param('code') code: string) {
    return await this.extractionService.getExtractFramesByCodeState(code);
  }

  /*
   * Retrieves all insta_content rows that are watched, not yet extracted, and
   * with publish_date greater than the provided date.
   * Sends each shortcode to the SQS queue.
   */
  @Get('run-extraction/date/:published_date')
  async extractFramesByPublishedDate(
    @Param('published_date') published_date: string,
  ) {
    return await this.extractionService.extractFramesByPublishedDate(
      published_date,
    );
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for insta_content rows
   * where is_watched is true and publish_date is greater than the provided date,
   * based on the ones where is_extracted is true.
   */
  @Get('run-extraction/date/:published_date/progress')
  async getExtractFramesByPublishedDateProgress(
    @Param('published_date') published_date: Date,
  ) {
    return await this.extractionService.getExtractFramesByPublishedDateProgress(
      published_date,
    );
  }

  /*
   * Sends extraction jobs for all insta_content rows that are not extracted.
   */
  @Get('run-extraction/all')
  async extractAllFrames() {
    return await this.extractionService.extractAllFrames();
  }

  /*
   * Returns the overall extraction progress: the percentage (rounded to two decimals)
   * of non-deactivated insta_content rows that have been extracted.
   */
  @Get('run-extraction/all/progress')
  async getExtractAllFramesProgress() {
    return await this.extractionService.getExtractAllFramesProgress();
  }

  /**
   * Gets the current state and in-memory progress from the cron service
   */
  @Get('extraction/:code/state')
  async getExtractionState(@Param('code') code: string) {
    return await this.extractionService.getExtractionState(code);
  }

  /**
   * Gets the full progress from the cron service
   */
  @Get('extraction/:code/progress-in-memory')
  async getExtractionProgressHistory(@Param('code') code: string) {
    return await this.extractionService.getExtractionProgressHistory(code);
  }

  /**
   * Gets the last extraction timestamp
   */
  @Get('last-extraction-timestamp')
  async getLastExtractionTimestamp() {
    return await this.extractionService.getLastExtractionTimestamp();
  }
}
