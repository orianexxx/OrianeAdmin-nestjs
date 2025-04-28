import { Controller, Get, Logger, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FramesExtractionService } from './frames.service';

@ApiTags('Extraction')
@Controller('extraction')
export class FramesExtractionController {
  private readonly logger = new Logger(FramesExtractionController.name);

  constructor(
    private readonly framesExtractionService: FramesExtractionService,
  ) {}

  /*
   * Sends extraction jobs for all insta_content rows that are not extracted.
   */
  @Get('frames/run/all')
  async extractAllVideos() {
    return await this.framesExtractionService.extractAllVideos();
  }

  /*
   * Sends a single message to SQS for the provided code.
   */
  @Get('frames/run/:code')
  async extractVideosByCode(@Param('code') code: string) {
    return await this.framesExtractionService.extractVideosByCode(code);
  }

  /*
   * Returns the overall extraction progress: the percentage (rounded to two decimals)
   * of non-deactivated insta_content rows that have been extracted.
   */
  @Get('frames/progress')
  async getExtractionProgress() {
    return await this.framesExtractionService.getExtractionProgress();
  }

  /*
   * Checks if the given code has already been extracted.
   * Returns true if is_extracted is true, false otherwise.
   */
  @Get('frames/verify-extraction/:code')
  async verifyExtractionByCode(@Param('code') code: string) {
    return await this.framesExtractionService.verifyExtractionByCode(code);
  }

  /**
   * Gets the last extraction timestamp
   */
  @Get('frames/last-extraction-timestamp')
  async getLastExtractionTimestamp() {
    return await this.framesExtractionService.getLastExtractionTimestamp();
  }
}
