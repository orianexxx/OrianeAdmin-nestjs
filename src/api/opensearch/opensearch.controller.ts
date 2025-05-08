import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Body,
} from '@nestjs/common';
import { ApiTags, ApiQuery, ApiBody } from '@nestjs/swagger';
import { AwsOsService } from '../../aws/aws.os.service';
import { OpenSearchService } from './opensearch.service';

@ApiTags('OpenSearch')
@Controller('opensearch')
export class OpenSearchController {
  constructor(
    private readonly oss: OpenSearchService,
    private readonly os: AwsOsService,
  ) {}

  /** Literal text search over videos */
  @Get('embeddings/search/videos')
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'size', required: false })
  @ApiQuery({ name: 'num_candidates', required: false })
  async searchVideos(
    @Query('q') q: string,
    @Query('size') size = '10',
    num_candidates = '100',
  ) {
    return this.oss.searchVideosHybrid(q, Number(size), Number(num_candidates));
  }

  /** Retrieve all frame vectors for a video */
  @Get('embeddings/search/frames/:videoOsId')
  async framesForVideo(@Param('videoOsId') videoOsId: string) {
    const body = { query: { term: { video_id: videoOsId } }, size: 10000 };
    return this.os.search('video_frames', body);
  }

  /** Visual k-NN search by image URL */
  @Get('embeddings/search/videos/visual')
  @ApiQuery({ name: 'url', required: true, description: 'Public image URL' })
  @ApiQuery({ name: 'k', required: false, description: 'Results (default 10)' })
  @ApiQuery({
    name: 'numCandidates',
    required: false,
    description: 'Search candidates (default 100)',
  })
  @ApiQuery({
    name: 'platform',
    required: false,
    description: 'Filter by platform',
  })
  async searchVideosByUrl(
    @Query('url') url: string,
    @Query('k') k = '10',
    @Query('numCandidates') numCandidates = '100',
    @Query('platform') platform?: string,
  ) {
    try {
      return this.oss.searchVideosByImage(
        url,
        Number(k),
        Number(numCandidates),
        platform,
      );
    } catch (e) {
      throw new HttpException(e.message, e.status || HttpStatus.BAD_REQUEST);
    }
  }

  /** Visual k-NN search by Base64 image payload */
  @Post('embeddings/search/videos/visual')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        b64: { type: 'string', description: 'Base64 image payload' },
      },
    },
  })
  async searchVideosByBase64(
    @Body('b64') b64: string,
    @Query('k') k = '10',
    @Query('numCandidates') numCandidates = '100',
    @Query('platform') platform?: string,
  ) {
    if (!b64) {
      throw new HttpException('Missing b64 image data', HttpStatus.BAD_REQUEST);
    }
    try {
      return this.oss.searchSimilarVideosFromBase64(
        b64,
        Number(k),
        Number(numCandidates),
        platform,
      );
    } catch (e) {
      throw new HttpException(e.message, e.status || HttpStatus.BAD_REQUEST);
    }
  }

  @Get('helper/convert-text-to-embeds/:text')
  async converTextToEmbeds(@Param('text') text: string) {
    return await this.oss.embedFromText(text);
  }
}
