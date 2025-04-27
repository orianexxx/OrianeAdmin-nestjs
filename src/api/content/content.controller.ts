import {
  Controller,
  Get,
  Post,
  Param,
  HttpException,
  HttpStatus,
  Logger,
  Query,
  Body,
  Delete,
} from '@nestjs/common';
import { ContentService } from './content.service';

@Controller('content')
export class ContentController {
  private readonly logger = new Logger(ContentController.name);

  constructor(private readonly contentService: ContentService) {}

  @Get('all')
  async getAllContent(
    @Query('content_type') content_type: 'monitored' | 'watched' = 'monitored',
    @Query('offset') offset: number = 0,
    @Query('limit') limit: number = 25,
    @Query('search') search?: string,
  ): Promise<{ data: any[]; total: number }> {
    return this.contentService.getAllContent(
      content_type,
      +offset,
      +limit,
      search,
    );
  }

  @Get('all/count')
  async getContentCount() {
    return this.contentService.getContentCount();
  }

  @Get('all/monitored/count')
  async getMonitoredContentCount() {
    return this.contentService.getMonitoredContentCount();
  }

  @Get('all/watched/count')
  async getWatchedContentCount() {
    return this.contentService.getWatchedContentCount();
  }

  @Get('all/downloaded/count')
  async getDownloadedVideosCount() {
    return await this.contentService.getDownloadedVideosCount();
  }

  @Get('all/extracted/count')
  async getExtractedVideosCount() {
    return await this.contentService.getExtractedVideosCount();
  }

  @Post('add-monitored-content')
  async addMonitoredContent(@Body() body: { url: string; username: string }) {
    return this.contentService.addMonitoredContent(body.url, body.username);
  }

  @Post('collect/:username')
  async triggerContentCollection(@Param('username') username: string) {
    this.logger.log(
      `🚀 Manually triggering content collection for ${username}`,
    );
    try {
      await this.contentService.triggerContentCollection(username);
      return { message: `Content collection started for ${username}` };
    } catch (error) {
      throw new HttpException(
        error.message,
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('scheduler/run')
  async triggerScheduler() {
    this.logger.log(`📅 Manually triggering scheduled content collection`);
    try {
      await this.contentService.triggerScheduler();
      return { message: 'Content scheduler triggered successfully' };
    } catch (error) {
      throw new HttpException(
        error.message,
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('refresh-content/:code')
  async refreshContentByCode(
    @Param('code') code: string,
  ): Promise<{ success: boolean; message: string }> {
    return await this.contentService.refreshContentByCode(code);
  }

  @Get('last-acquisition-timestamp')
  async getLastContentCollectorTimestamp() {
    return await this.contentService.getLastContentCollectorTimestamp();
  }

  @Get('run-update-watched-content/all')
  async updateAllWatchedContent() {
    return await this.contentService.updateWatchedUsersContent();
  }

  @Get('run-update-watched-content/all/progress')
  async getUpdateWatchedContentProgress() {
    return await this.contentService.getUpdateWatchedContentProgress();
  }

  @Get('run-update-watched-content/:username')
  async updateAllWatchedContentByUsername(@Param('username') username: string) {
    return await this.contentService.updateWatchedUsersContentByUsername(
      username,
    );
  }

  @Get('get-image/buffer/:id_code')
  async getPortraitImage(@Param('id_code') id_code: string) {
    if (id_code.length > 22) {
      return await this.contentService.getImageById(id_code);
    } else {
      return await this.contentService.getImageByCode(id_code);
    }
  }

  @Get('get-image/url/:id_code')
  async getImageUrl(@Param('id_code') id_code: string) {
    if (id_code.length > 22) {
      return await this.contentService.getImageUrlById(id_code);
    } else {
      return await this.contentService.getImageUrlByCode(id_code);
    }
  }

  @Get('get-video/buffer/:id_code')
  async getVideo(@Param('id_code') id_code: string) {
    if (id_code.length > 28) {
      return await this.contentService.getVideoById(id_code);
    } else {
      return await this.contentService.getVideoByCode(id_code);
    }
  }

  @Get('get-video/url/:id_code')
  async getVideoUrl(@Param('id_code') id_code: string) {
    if (id_code.length > 28) {
      return await this.contentService.getVideoUrlById(id_code);
    } else {
      return await this.contentService.getVideoUrlByCode(id_code);
    }
  }

  @Get('get-published-date/:code')
  async getPublishDateByCode(@Param('code') code: string) {
    return await this.contentService.getPublishDateByCode(code);
  }

  @Get('get-frames-image/:code/:frame_number')
  async getFramesImage(
    @Param('code') code: string,
    @Param('frame_number') frame_number: number,
  ) {
    return await this.contentService.getFramesImage(code, frame_number);
  }

  @Delete('code/:code')
  async deleteContent(@Param('code') code: string) {
    return await this.contentService.deleteContent(code);
  }

  @Delete('id/:id')
  async deleteContentById(@Param('id') id: string) {
    return await this.contentService.deleteContentById(id);
  }
}
