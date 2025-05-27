import { Controller, Get, Logger, Param } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AwsOsService } from '../../aws/aws.os.service';
import { ExtractionService } from './extraction.service';

@ApiTags('Extraction')
@ApiBearerAuth()
@Controller('extraction')
export class ExtractionController {
  private readonly logger = new Logger(ExtractionController.name);

  constructor(
    private readonly extractionService: ExtractionService,
    private readonly awsOsService: AwsOsService,
  ) {}

  // Embeddings endpoints
  @Get('embeddings/run/all')
  @ApiOperation({
    summary: 'Queue all unembedded videos for embedding processing.',
  })
  @ApiResponse({
    status: 200,
    description: 'Batch embedding process initiated. Returns statistics.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async embedAll() {
    this.logger.log(
      'Request received to run embedding for all unembedded content.',
    );
    return this.extractionService.embedAll();
  }

  @Get('embeddings/run/:code')
  @ApiOperation({
    summary: 'Queue a single video (by code) for embedding processing.',
  })
  @ApiParam({
    name: 'code',
    description: 'The unique code of the video content.',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Embedding process for the code initiated or status returned.',
  })
  @ApiResponse({
    status: 404,
    description: 'Content with the given code not found.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async embedByCode(@Param('code') code: string) {
    this.logger.log(`Request received to run embedding for code: ${code}`);
    return this.extractionService.embedByCode(code);
  }

  @Get('embeddings/verify/:code')
  @ApiOperation({
    summary: 'Verify if a specific video (by code) has already been embedded.',
  })
  @ApiParam({
    name: 'code',
    description: 'The unique code of the video content.',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Returns embedding status.',
    schema: {
      example: { code: 'example_code', isEmbedded: true, exists: true },
    },
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async verifyEmbeddingStatus(@Param('code') code: string) {
    this.logger.log(
      `Request received to verify embedding status for code: ${code}`,
    );
    return this.extractionService.checkEmbeddingStatus(code);
  }

  @Get('embeddings/count/videos')
  @ApiOperation({ summary: 'Get a count of videos from AwsOsService.' })
  @ApiResponse({
    status: 200,
    description: 'Count of videos.',
    schema: { example: { count: 123 } },
  })
  async countVideos() {
    this.logger.log('Request received to count videos via AwsOsService.');
    const count = await this.awsOsService.count('videos');
    return { count };
  }

  // Frames endpoints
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
    return await this.extractionService.extractAllFrames();
  }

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
    return await this.extractionService.extractFramesByCode(code);
  }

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
    return await this.extractionService.getExtractionProgress();
  }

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
    return await this.extractionService.verifyExtractionByCode(code);
  }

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
    return await this.extractionService.getLastExtractionTimestamp();
  }
}
