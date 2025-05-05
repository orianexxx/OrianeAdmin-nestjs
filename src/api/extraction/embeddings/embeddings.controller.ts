import {
  Controller,
  Get,
  Param,
  Query,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { AwsOsService } from '../../../aws/aws.os.service';
import { EmbeddingsService } from './embeddings.service';

@ApiTags('Extraction')
@Controller('extraction')
export class EmbeddingsController {
  constructor(
    private readonly svc: EmbeddingsService,
    private readonly os: AwsOsService,
  ) {}

  /* ───────── 1‑to‑1 with Frames controller ───────────────────── */

  /** queue *all* un‑embedded videos */
  @Get('embeddings/run/all')
  async embedAll() {
    return this.svc.embedAll();
  }

  /** queue a single shortcode */
  @Get('embeddings/run/:code')
  async embedByCode(@Param('code') code: string) {
    return this.svc.embedByCode(code);
  }

  /** quick yes/no for one shortcode */
  @Get('embeddings/verify/:code')
  async verify(@Param('code') code: string) {
    return this.svc['alreadyEmbedded'](code);
  }

  /* ───────── Search helpers (minimal v1) ─────────────────────── */

  /**
   * Full‑text search over the **videos** summary index.
   * `q` → text term; `size` → result count (default 10).
   */
  @Get('embeddings/search/videos')
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'size', required: false })
  async searchVideos(@Query('q') q: string, @Query('size') size = '10') {
    if (!q) {
      throw new HttpException('Missing q param', HttpStatus.BAD_REQUEST);
    }
    const body = {
      query: { multi_match: { query: q, fields: ['code', 'platform'] } },
      size: Number(size) || 10,
    };
    return this.os.search('videos', body);
  }

  /**
   * Retrieve all frame vectors for a given video id
   * (id format = `platform.code`).
   */
  @Get('embeddings/search/frames/:videoOsId')
  async framesForVideo(@Param('videoId') videoId: string) {
    const body = { query: { term: { video_id: videoId } }, size: 10000 };
    return this.os.search('video_frames', body);
  }
}
