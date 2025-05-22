// src/opensearch/opensearch.controller.ts
import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Body,
  Logger,
  ValidationPipe, // For validating DTOs
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AwsOsService } from '../../aws/aws.os.service'; // Adjust path
import { OpenSearchService } from './opensearch.service';
import {
  SearchVideosHybridQueryDto,
  SearchVideosByUrlQueryDto,
  SearchVideosByBase64BodyDto,
  SearchVideosByBase64QueryDto,
} from './dto/opensearch-query.dto';

@ApiTags('OpenSearch')
@Controller('opensearch')
export class OpenSearchController {
  private readonly logger = new Logger(OpenSearchController.name);

  constructor(
    private readonly openSearchService: OpenSearchService, // Renamed 'oss'
    private readonly awsOsService: AwsOsService, // Renamed 'os'
  ) {}

  /** Literal text search (hybrid) over videos */
  @Get('search/videos/hybrid') // Changed path for clarity, original was 'embeddings/search/videos'
  @ApiOperation({
    summary: 'Perform a hybrid (text + vector) search for videos.',
  })
  @ApiResponse({ status: 200, description: 'Hybrid search results.' })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., missing query parameter).',
  })
  async searchVideosHybrid(
    // Renamed from searchVideos
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: SearchVideosHybridQueryDto,
  ) {
    this.logger.log(
      `Hybrid search request for query: "${queryDto.q}", size: ${queryDto.size}, num_candidates: ${queryDto.num_candidates}`,
    );
    return this.openSearchService.searchVideosHybrid(
      queryDto.q,
      queryDto.size,
      queryDto.num_candidates, // Use num_candidates from DTO
    );
  }

  /** Retrieve all frame vectors for a video from OpenSearch */
  @Get('frames/:videoOsId') // Changed path from 'embeddings/search/frames/:videoOsId'
  @ApiOperation({
    summary:
      'Retrieve all frame vectors for a specific video ID from OpenSearch.',
  })
  @ApiParam({
    name: 'videoOsId',
    description: 'The OpenSearch document ID for the video.',
    type: String,
  })
  @ApiResponse({ status: 200, description: 'Frame vectors for the video.' })
  @ApiResponse({
    status: 404,
    description: 'Video ID not found in OpenSearch.',
  })
  async getFramesForVideo(@Param('videoOsId') videoOsId: string) {
    // Renamed from framesForVideo
    this.logger.log(`Request to get frames for videoOsId: ${videoOsId}`);
    const queryBody = { query: { term: { video_id: videoOsId } }, size: 10000 }; // Assuming 'video_id' is the field in 'video_frames' index
    // Ensure 'video_frames' is the correct index name and queryBody structure is what AwsOsService.search expects
    return this.awsOsService.search('video_frames', queryBody);
  }

  /** Visual k-NN search by image URL */
  @Get('search/videos/by-image-url') // Changed path
  @ApiOperation({
    summary: 'Perform a visual k-NN search for videos using an image URL.',
  })
  @ApiResponse({ status: 200, description: 'Visual search results.' })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., invalid URL or parameters).',
  })
  async searchVideosByImageUrl(
    // Renamed from searchVideosByUrl
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: SearchVideosByUrlQueryDto,
  ) {
    this.logger.log(
      `Visual search by URL request: ${queryDto.url}, k: ${queryDto.k}, numCandidates: ${queryDto.numCandidates}, platform: ${queryDto.platform}`,
    );
    try {
      return this.openSearchService.searchVideosByImage(
        queryDto.url,
        queryDto.k,
        queryDto.numCandidates,
        queryDto.platform,
      );
    } catch (e: any) {
      // Service should throw NestJS HttpExceptions, but as a fallback:
      this.logger.error(
        `Error in searchVideosByImageUrl: ${e.message}`,
        e.stack,
      );
      throw new HttpException(
        e.message || 'Error processing visual search by URL',
        e.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /** Visual k-NN search by Base64 image payload */
  @Post('search/videos/by-image-base64') // Changed path and method to POST
  @ApiOperation({
    summary:
      'Perform a visual k-NN search for videos using a Base64 encoded image.',
  })
  @ApiResponse({ status: 200, description: 'Visual search results.' })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., missing or invalid b64 data).',
  })
  async searchVideosByImageBase64(
    // Renamed from searchVideosByBase64
    @Body(ValidationPipe) bodyDto: SearchVideosByBase64BodyDto,
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: SearchVideosByBase64QueryDto,
  ) {
    this.logger.log(
      `Visual search by Base64 image request, k: ${queryDto.k}, numCandidates: ${queryDto.numCandidates}, platform: ${queryDto.platform}`,
    );
    // Removed direct check for !b64 as ValidationPipe with @IsNotEmpty in DTO handles it.
    try {
      return this.openSearchService.searchSimilarVideosFromBase64(
        bodyDto.b64,
        queryDto.k,
        queryDto.numCandidates,
        queryDto.platform,
      );
    } catch (e: any) {
      this.logger.error(
        `Error in searchVideosByImageBase64: ${e.message}`,
        e.stack,
      );
      throw new HttpException(
        e.message || 'Error processing visual search by Base64',
        e.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('utils/embed-text/:text') // Changed path for clarity
  @ApiOperation({
    summary: 'Utility to get embedding for a given text string.',
  })
  @ApiParam({ name: 'text', description: 'Text to embed.', type: String })
  @ApiResponse({ status: 200, description: 'Text embedding vector.' })
  async getEmbeddingForText(@Param('text') text: string) {
    // Renamed from converTextToEmbeds
    this.logger.log(`Request to embed text: "${text.substring(0, 50)}..."`);
    return await this.openSearchService.embedText(text);
  }
}
