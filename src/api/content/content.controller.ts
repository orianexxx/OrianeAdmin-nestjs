import {
  Controller,
  Get,
  Post,
  Param,
  HttpException,
  HttpStatus,
  Logger,
  Query,
  HttpCode,
  Body,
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

  @Post('add-protected')
  async addProtectedContent(
    @Body() body: { url: string; username: string; environment: string },
  ) {
    return this.contentService.addProtectedContent(body.url, body.username);
  }

  @Post('update-thumbnails')
  @HttpCode(HttpStatus.OK)
  async updateThumbnailsManually(): Promise<{ message: string }> {
    await this.contentService.updateProtectedParams();
    return { message: 'Thumbnails updated successfully' };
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

  @Get('refresh-content-by-code/:code')
  async refreshContentByCode(@Param('code') code: string) {
    return await this.contentService.refreshContentByCode(code);
  }

  @Get('run-update-watched-content/all')
  async updateAllWatchedContent() {
    return await this.contentService.updateWatchedUsersContent();
  }

  @Get('run-update-watched-content/:username')
  async updateAllWatchedContentByUsername(@Param('username') username: string) {
    return await this.contentService.updateWatchedUsersContentByUsername(username);
  }

  @Get('get-content-progress')
  async getContentProgress() {
    return await this.contentService.getContentProgress();
  }

  @Get('run-extract-all-frames')
  async extractAllFrames() {
    return await this.contentService.extractAllFrames();
  }

  @Get('get-extract-frames-progress')
  async extractFramesProgress() {
    return await this.contentService.getExtractFramesProgress();
  }

  @Get('get-image/:id')
  async getPortraitImage(@Param('id') id: string) {
    if (id.length > 22) {
      return await this.contentService.getImageById(id);
    } else {
      return await this.contentService.getImageByCode(id);
    }
  }

  @Get('get-video/:id')
  async getVideo(@Param('id') id: string) {
    if (id.length > 28) {
      return await this.contentService.getVideoById(id);
    } else {
      return await this.contentService.getVideoByCode(id);
    }
  }

}
