import { Controller, Post, Get, Param, Body, Query } from '@nestjs/common';
import { QdrantService } from './qdrant.service';
import {
  SearchByTextDto,
  SearchByImageDto,
  SearchByVideoDto,
  AddImageDto,
  AddVideoDto,
} from './qdrant.dto';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';

@ApiTags('Qdrant')
@ApiBearerAuth()
@Controller('qdrant')
export class QdrantController {
  constructor(private readonly qdrant: QdrantService) {}

  @Post('search/text')
  async searchText(@Body() dto: SearchByTextDto) {
    // 1. Embed the prompt
    const vector = await this.qdrant.embedText(dto.prompt);
    // 2. Search Qdrant
    const results = await this.qdrant.searchByVector(vector, null, dto.topK);
    return results; // [{ id: string, score: number }, …]
  }

  @Get('search/image/:imageId')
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

  @Get('search/video/:videoId')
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

  @Post('add/image')
  async addImage(@Body() dto: AddImageDto) {
    // const { buffer, metadata } = dto;
    // const result = await this.qdrant.addImage(buffer, metadata);
    // return result;
    return dto;
  }

  @Post('add/video')
  async addVideo(@Body() dto: AddVideoDto) {
    // const { buffer, metadata } = dto;
    // const result = await this.qdrant.addVideo(buffer, metadata);
    // return result;
    return dto;
  }
}
