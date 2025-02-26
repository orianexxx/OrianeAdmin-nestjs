import {
  Controller,
  Body,
  Get,
  Post,
  Put,
  Param,
  HttpException,
  BadRequestException,
  HttpStatus,
  Logger,
  Query,
} from '@nestjs/common';
import { WatchedContentService } from './watched.service';

@Controller('content/watched')
export class WatchedContentController {
  private readonly logger = new Logger(WatchedContentController.name);

  constructor(private readonly watchedContentService: WatchedContentService) {}

  @Get('/all')
  async getAllWatchedContentPaginated(
    @Query('limit') limit: string,
    @Query('prev') prev?: string,
    @Query('next') next?: string,
    @Query('search') search?: string,
  ): Promise<{
    data: any[];
    nextCursor: string | null;
    prevCursor: string | null;
  }> {
    try {
      const limitNumber = limit ? parseInt(limit, 10) : 25;
      return await this.watchedContentService.getAllWatchedContent(
        limitNumber,
        prev,
        next,
        search,
      );
    } catch (error) {
      throw new HttpException(
        `Error fetching watched content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('/count')
  async countWatchedContent() {
    try {
      return await this.watchedContentService.countWatchedContent();
    } catch (error) {
      throw new HttpException(
        `Error fetching watched content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':username')
  async getWatchedContent(@Param('username') username: string) {
    this.logger.log(`🔍 Fetching watched content for ${username}`);
    try {
      return await this.watchedContentService.getWatchedContent(username);
    } catch (error) {
      throw new HttpException(
        error.message,
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('collect/:username')
  async triggerContentCollection(@Param('username') username: string) {
    this.logger.log(
      `🚀 Manually triggering content collection for ${username}`,
    );
    try {
      await this.watchedContentService.triggerContentCollection(username);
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
      await this.watchedContentService.triggerScheduler();
      return { message: 'Content scheduler triggered successfully' };
    } catch (error) {
      throw new HttpException(
        error.message,
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Put('status/by-id')
  async updateStatusById(
    @Body() body: { id: string; status: string },
  ): Promise<any> {
    const { id, status } = body;

    if (!id || !status) {
      throw new BadRequestException('id and status are required.');
    }

    return this.watchedContentService.updateWatchedContentById(id, { status });
  }
}
