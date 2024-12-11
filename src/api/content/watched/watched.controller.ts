import { Controller, Get, Post, Body } from '@nestjs/common';
import { WatchedContentService } from './watched.service';

@Controller('api/content/watched')
export class WatchedContentController {
  constructor(private readonly contentService: WatchedContentService) {}

  @Get()
  async getAllWatchedContent() {
    return await this.contentService.getAllWatchedContent();
  }

  @Post()
  async createWatchedContent(@Body() content: any) {
    return await this.contentService.createWatchedContent(content);
  }
}
