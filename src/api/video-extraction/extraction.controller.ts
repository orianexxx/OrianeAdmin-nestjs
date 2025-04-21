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
  async extractVideosByCode(@Param('code') code: string) {
    return await this.extractionService.extractVideosByCode(code);
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for the provided code.
   */
  @Get('run-extraction/code/:code/progress')
  async getExtractVideosByCodeProgress(@Param('code') code: string) {
    return await this.extractionService.getExtractVideosByCodeProgress(code);
  }

  /*
   * Returns the progress state of the extraction for a given shortcode.
   */
  @Get('run-extraction/code/:code/state')
  async getExtractVideosByCodeState(@Param('code') code: string) {
    return await this.extractionService.getExtractVideosByCodeState(code);
  }

  /*
   * Retrieves all insta_content rows that are watched, not yet extracted, and
   * with publish_date greater than the provided date.
   * Sends each shortcode to the SQS queue.
   */
  @Get('run-extraction/date/:published_date')
  async extractVideosByPublishedDate(
    @Param('published_date') published_date: string,
  ) {
    return await this.extractionService.extractVideosByPublishedDate(
      published_date,
    );
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for insta_content rows
   * where is_watched is true and publish_date is greater than the provided date,
   * based on the ones where is_extracted is true.
   */
  @Get('run-extraction/date/:published_date/progress')
  async getExtractVideosByPublishedDateProgress(
    @Param('published_date') published_date: Date,
  ) {
    return await this.extractionService.getExtractVideosByPublishedDateProgress(
      published_date,
    );
  }

  /*
   * Sends extraction jobs for all insta_content rows that are not extracted.
   */
  @Get('run-extraction/all')
  async extractAllVideos() {
    return await this.extractionService.extractAllVideos();
  }

  /*
   * Returns the overall extraction progress: the percentage (rounded to two decimals)
   * of non-deactivated insta_content rows that have been extracted.
   */
  @Get('run-extraction/all/progress')
  async getExtractAllVideosProgress() {
    return await this.extractionService.getExtractAllVideosProgress();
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
