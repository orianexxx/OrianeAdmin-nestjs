// src/qdrant/qdrant.controller.ts
import { Controller, Post, Get, Param, Body, Query } from '@nestjs/common';
import { QdrantService } from './qdrant.service';
import {
  SearchByTextDto,
  SearchByImageDto,
  SearchByVideoDto,
} from './qdrant.dto';

@Controller('search')
export class QdrantController {
  constructor(private readonly qdrant: QdrantService) {}

  @Post('text')
  async searchText(@Body() dto: SearchByTextDto) {
    // 1. Embed the prompt
    const vector = await this.qdrant.embedText(dto.prompt);
    // 2. Search Qdrant
    const results = await this.qdrant.searchByVector(vector, null, dto.topK);
    return results; // [{ id: string, score: number }, …]
  }

  @Get('image/:imageId')
  async searchImage(
    @Param() params: SearchByImageDto,
    @Query('topK') topK?: number,
  ) {
    const k = topK ?? params.topK;
    // 1. Fetch the stored embedding for this image
    const point = await this.qdrant.getPoint(params.imageId);
    // 2. Search by that vector
    const results = await this.qdrant.searchByVector(point.vector, null, k);
    return results;
  }

  @Get('video/:videoId')
  async searchVideo(
    @Param() params: SearchByVideoDto,
    @Query('topK') topK?: number,
  ) {
    const k = topK ?? params.topK;
    // Assumes you ingested a video-level point under id = `video:<videoId>`
    const point = await this.qdrant.getPoint(`video:${params.videoId}`);
    const results = await this.qdrant.searchByVector(point.vector, null, k);
    return results;
  }
}
