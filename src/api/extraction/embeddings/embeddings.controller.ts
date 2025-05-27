import { Controller, Get, Param, Logger } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AwsOsService } from '../../../aws/aws.os.service';
import { EmbeddingsService } from './embeddings.service';

@ApiTags('Embeddings & Extraction')
@ApiBearerAuth()
@Controller('extraction')
export class EmbeddingsController {
  private readonly logger = new Logger(EmbeddingsController.name);

  constructor(
    private readonly embeddingsService: EmbeddingsService,
    private readonly awsOsService: AwsOsService,
  ) {}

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
    this.logger.log(`Request received to run embedding for code: ${code}`);
    return this.embeddingsService.embedByCode(code);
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
    return this.embeddingsService.checkEmbeddingStatus(code);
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
}
