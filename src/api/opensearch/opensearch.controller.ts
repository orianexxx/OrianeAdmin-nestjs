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
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AwsOsService } from '../../aws/aws.os.service';
import { OpenSearchService } from './opensearch.service';
import {
  SearchVideosHybridQueryDto,
  SearchVideosByUrlQueryDto,
  SearchVideosByBase64BodyDto,
  SearchVideosByBase64QueryDto,
} from './dto/opensearch-query.dto';

@ApiTags('OpenSearch')
@ApiBearerAuth()
@Controller('opensearch')
export class OpenSearchController {
  private readonly logger = new Logger(OpenSearchController.name);

  constructor(
    private readonly openSearchService: OpenSearchService,
    private readonly awsOsService: AwsOsService,
  ) {}

  /** Literal text search (hybrid) over videos */
  @Get('search/videos/hybrid')
  @ApiOperation({
    summary: 'Perform a hybrid (text + vector) search for videos.',
  })
  @ApiResponse({ status: 200, description: 'Hybrid search results.' })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., missing query parameter).',
  })
  async searchVideosHybrid(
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
      queryDto.num_candidates,
    );
  }

  /** Retrieve all frame vectors for a video from OpenSearch */
  @Get('frames/:videoOsId')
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
    this.logger.log(`Request to get frames for videoOsId: ${videoOsId}`);
    const queryBody = { query: { term: { video_id: videoOsId } }, size: 10000 };
    return this.awsOsService.search('video_frames', queryBody);
  }

  /** Visual k-NN search by image URL */
  @Get('search/videos/by-image-url')
  @ApiOperation({
    summary: 'Perform a visual k-NN search for videos using an image URL.',
  })
  @ApiResponse({ status: 200, description: 'Visual search results.' })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., invalid URL or parameters).',
  })
  async searchVideosByImageUrl(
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
      // TODO: Service should throw NestJS HttpExceptions, but as a fallback:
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
  @Post('search/videos/by-image-base64')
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

  @Get('utils/embed-text/:text')
  @ApiOperation({
    summary: 'Utility to get embedding for a given text string.',
  })
  @ApiParam({ name: 'text', description: 'Text to embed.', type: String })
  @ApiResponse({ status: 200, description: 'Text embedding vector.' })
  async getEmbeddingForText(@Param('text') text: string) {
    this.logger.log(`Request to embed text: "${text.substring(0, 50)}..."`);
    return await this.openSearchService.embedText(text);
  }
}
