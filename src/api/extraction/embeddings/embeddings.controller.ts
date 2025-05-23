import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AwsOsService } from '../../../aws/aws.os.service';
import { EmbeddingsService } from './embeddings.service';

@ApiTags('Extraction')
@Controller('extraction')
export class EmbeddingsController {
  constructor(
    private readonly svc: EmbeddingsService,
    private readonly os: AwsOsService,
  ) {}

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

  @Get('embeddings/count/videos')
  async countVideos() {
    const count = await this.os.count('videos');
    return { count };
  }
}
