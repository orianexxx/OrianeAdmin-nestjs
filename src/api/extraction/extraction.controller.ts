// import { Controller, Get, Logger, Param } from '@nestjs/common';
// import { ApiTags } from '@nestjs/swagger';
// import { ExtractionService } from './extraction.service';

// @ApiTags('Extraction')
// @Controller('extraction')
// export class ExtractionController {
//   private readonly logger = new Logger(ExtractionController.name);

//   constructor(private readonly extractionService: ExtractionService) {}

//   /*
//    * Sends extraction jobs for all insta_content rows that are not extracted.
//    */
//   @Get('run/all')
//   async extractAllVideos() {
//     return await this.extractionService.extractAllVideos();
//   }

//   /*
//    * Sends a single message to SQS for the provided code.
//    */
//   @Get('run/:code')
//   async extractVideosByCode(@Param('code') code: string) {
//     return await this.extractionService.extractVideosByCode(code);
//   }

//   /*
//    * Returns the overall extraction progress: the percentage (rounded to two decimals)
//    * of non-deactivated insta_content rows that have been extracted.
//    */
//   @Get('progress')
//   async getExtractionProgress() {
//     return await this.extractionService.getExtractionProgress();
//   }

//   /*
//    * Checks if the given code has already been extracted.
//    * Returns true if is_extracted is true, false otherwise.
//    */
//   @Get('verify-extraction/:code')
//   async verifyExtractionByCode(@Param('code') code: string) {
//     return await this.extractionService.verifyExtractionByCode(code);
//   }

//   /**
//    * Gets the last extraction timestamp
//    */
//   @Get('last-extraction-timestamp')
//   async getLastExtractionTimestamp() {
//     return await this.extractionService.getLastExtractionTimestamp();
//   }
// }
