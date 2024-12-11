import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { WatchedContentService } from './watched.service';

@Controller('api/content/watched')
export class WatchedContentController {
  constructor(private readonly contentService: WatchedContentService) {}

  @Get()
  async getAllWatchedContent() {
    return await this.contentService.getAllWatchedContent();
  }

  @Get(':id')
  async getWatchedContentById(@Param('id') id: string) {
    return await this.contentService.getWatchedContentById(id);
  }

  @Post()
  async createWatchedContent(@Body() content: any) {
    return await this.contentService.createWatchedContent(content);
  }

  @Put(':id')
  async updateWatchedContent(@Param('id') id: string, @Body() content: any) {
    return await this.contentService.updateWatchedContent(id, content);
  }

  @Delete(':id')
  async deleteWatchedContent(@Param('id') id: string) {
    return await this.contentService.deleteWatchedContent(id);
  }
}
