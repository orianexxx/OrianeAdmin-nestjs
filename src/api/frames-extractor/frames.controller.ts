import { Controller, Get, Logger, Param } from '@nestjs/common';
import { FramesExtractorService } from './frames.service';

@Controller('video-frames')
export class FramesExtractorController {
  private readonly logger = new Logger(FramesExtractorController.name);

  constructor(
    private readonly framesExtractorService: FramesExtractorService,
  ) {}

  /*
   * Checks if the given code has already been extracted.
   * Returns true if is_extracted is true, false otherwise.
   */
  @Get('verify-extraction/:code')
  async verifyExtractionByCode(@Param('code') code: string) {
    return await this.framesExtractorService.verifyExtractionByCode(code);
  }

  /*
   * Sends a single message to SQS for the provided code.
   */
  @Get('run-extract-frames/code/:code')
  async extractFramesByCode(@Param('code') code: string) {
    return await this.framesExtractorService.extractFramesByCode(code);
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for the provided code.
   */
  @Get('run-extract-frames/code/:code/progress')
  async getExtractFramesByCodeProgress(@Param('code') code: string) {
    return await this.framesExtractorService.getExtractFramesByCodeProgress(
      code,
    );
  }

  /*
   * Returns the progress state of the extraction for a given shortcode.
   */
  @Get('run-extract-frames/code/:code/state')
  async getExtractFramesByCodeState(@Param('code') code: string) {
    return await this.framesExtractorService.getExtractFramesByCodeState(code);
  }

  /*
   * Retrieves all insta_content rows that are watched, not yet extracted, and
   * with publish_date greater than the provided date.
   * Sends each shortcode to the SQS queue.
   */
  @Get('run-extract-frames/date/:published_date')
  async extractFramesByPublishedDate(
    @Param('published_date') published_date: string,
  ) {
    return await this.framesExtractorService.extractFramesByPublishedDate(
      published_date,
    );
  }

  /*
   * Returns the extraction progress (percentage rounded to two decimals) for insta_content rows
   * where is_watched is true and publish_date is greater than the provided date,
   * based on the ones where is_extracted is true.
   */
  @Get('run-extract-frames/date/:published_date/progress')
  async getExtractFramesByPublishedDateProgress(
    @Param('published_date') published_date: Date,
  ) {
    return await this.framesExtractorService.getExtractFramesByPublishedDateProgress(
      published_date,
    );
  }

  /*
   * Sends extraction jobs for all insta_content rows that are not extracted.
   */
  @Get('run-extract-frames/all')
  async extractAllFrames() {
    return await this.framesExtractorService.extractAllFrames();
  }

  /*
   * Returns the overall extraction progress: the percentage (rounded to two decimals)
   * of non-deactivated insta_content rows that have been extracted.
   */
  @Get('run-extract-frames/all/progress')
  async getExtractAllFramesProgress() {
    return await this.framesExtractorService.getExtractAllFramesProgress();
  }

  /**
   * Gets the current state and in-memory progress from the cron service
   */
  @Get('extraction/:code/state')
  async getExtractionState(@Param('code') code: string) {
    return await this.framesExtractorService.getExtractionState(code);
  }

  /**
   * Gets the full progress from the cron service
   */
  @Get('extraction/:code/progress-in-memory')
  async getExtractionProgressHistory(@Param('code') code: string) {
    return await this.framesExtractorService.getExtractionProgressHistory(code);
  }
}
