import { Controller, Get, Logger, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CropperService } from './cropper.service';

@ApiTags('Extraction')
@Controller('extraction')
export class CropperController {
  private readonly logger = new Logger(CropperController.name);

  constructor(private readonly cropperService: CropperService) {}

  /*
   * Sends cropper jobs for all insta_content rows that are not extracted.
   */
  @Get('cropper/run/all')
  async extractAllVideos() {
    return await this.cropperService.extractAllVideos();
  }

  /*
   * Sends a single message to SQS for the provided code.
   */
  @Get('cropper/run/:code')
  async extractVideosByCode(@Param('code') code: string) {
    return await this.cropperService.extractVideosByCode(code);
  }

  /*
   * Returns the overall cropper progress: the percentage (rounded to two decimals)
   * of non-deactivated insta_content rows that have been extracted.
   */
  @Get('cropper/progress')
  async getCropperProgress() {
    return await this.cropperService.getCropperProgress();
  }

  /*
   * Checks if the given code has already been extracted.
   * Returns true if is_extracted is true, false otherwise.
   */
  @Get('cropper/verify-cropper/:code')
  async verifyCropperByCode(@Param('code') code: string) {
    return await this.cropperService.verifyCropperByCode(code);
  }

  /**
   * Gets the last cropper timestamp
   */
  @Get('cropper/last-cropper-timestamp')
  async getLastCropperTimestamp() {
    return await this.cropperService.getLastCropperTimestamp();
  }
}
