// src/embeddings/embeddings.controller.ts (Adjust path as necessary)
import { Controller, Get, Param, Logger } from '@nestjs/common'; // Added ParseUUIDPipe if codes are UUIDs
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AwsOsService } from '../../../aws/aws.os.service'; // Adjust path
import { EmbeddingsService } from './embeddings.service';

@ApiTags('Embeddings & Extraction') // Updated Tag
@Controller('extraction') // Base path from original controller
export class EmbeddingsController {
  private readonly logger = new Logger(EmbeddingsController.name); // Optional: if controller needs its own logging

  constructor(
    private readonly embeddingsService: EmbeddingsService, // Renamed 'svc' to 'embeddingsService' for clarity
    private readonly awsOsService: AwsOsService, // Renamed 'os' to 'awsOsService' for clarity
  ) {}

  /** Queue *all* un-embedded videos */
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
    return this.embeddingsService.embedAll();
  }

  /** Queue a single shortcode for embedding */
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
    // If 'code' is expected to be a UUID, add ParseUUIDPipe: @Param('code', ParseUUIDPipe)
    this.logger.log(`Request received to run embedding for code: ${code}`);
    return this.embeddingsService.embedByCode(code); // platform defaults to 'instagram' in service
  }

  /** Quick yes/no check if a shortcode has been embedded */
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
    // Renamed method, using public service method
    // If 'code' is expected to be a UUID, add ParseUUIDPipe: @Param('code', ParseUUIDPipe)
    this.logger.log(
      `Request received to verify embedding status for code: ${code}`,
    );
    return this.embeddingsService.checkEmbeddingStatus(code); // Call the new public method
  }

  /** Count videos (uses AwsOsService, independent of EmbeddingsService refactor) */
  @Get('embeddings/count/videos')
  @ApiOperation({ summary: 'Get a count of videos from AwsOsService.' }) // Example summary
  @ApiResponse({
    status: 200,
    description: 'Count of videos.',
    schema: { example: { count: 123 } },
  })
  async countVideos() {
    this.logger.log('Request received to count videos via AwsOsService.');
    const count = await this.awsOsService.count('videos'); // Assuming 'videos' is a valid key for os.count
    return { count };
  }
}
