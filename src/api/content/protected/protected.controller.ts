import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  BadRequestException,
  HttpException,
  HttpStatus,
  HttpCode,
  Response,
} from '@nestjs/common';
import { ProtectedContentService } from './protected.service';

@Controller('content/protected')
export class ProtectedContentController {
  constructor(private readonly contentService: ProtectedContentService) {}

  @Get('/count')
  async countProtectedContent() {
    try {
      return await this.contentService.countProtectedContent();
    } catch (error) {
      throw new HttpException(
        `Error fetching watched content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
  @Get('/all')
  async getAllProtectedContentPaginated(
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
      return await this.contentService.getProtectedContent(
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

  @Get()
  async getProtectedContentById(@Query('userId', ParseIntPipe) userId: number) {
    if (!userId) {
      throw new BadRequestException('userId is required');
    }

    return await this.contentService.getAllProtectedContentById(userId);
  }

  @Post()
  async addProtectedContent(
    @Body() body: { url: string; username: string; environment: string },
  ) {
    return this.contentService.addProtectedContent(body.url, body.username);
  }

  @Post('update-thumbnails')
  @HttpCode(HttpStatus.OK)
  async updateThumbnailsManually(): Promise<{ message: string }> {
    await this.contentService.updateThumbnails();
    return { message: 'Thumbnails updated successfully' };
  }
  @Post('test-add')
  async testAddProtectedContent(
    @Query('url') url: string,
    @Query('username') username: string,
    @Response() res,
  ) {
    try {
      const result = await this.contentService.addProtectedContent(
        url,
        username,
      );
      return res.status(HttpStatus.OK).json({ success: true, result });
    } catch (error) {
      console.error('🔴 Error en testAddProtectedContent:', error);
      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .json({ success: false, error: error.message });
    }
  }
  @Put(':id')
  async updateProtectedContent(
    @Param('media_id') mediaId: string,
    @Body() content: any,
  ) {
    if (!mediaId) {
      throw new BadRequestException('media_id is required');
    }

    return await this.contentService.updateProtectedContent(mediaId, content);
  }

  @Put('status/by-id')
  async updateStatusById(
    @Body() body: { id: string; status: string },
  ): Promise<any> {
    const { id, status } = body;

    if (!id || !status) {
      throw new BadRequestException('id and status are required.');
    }

    return this.contentService.updateProtectedContentById(id, { status });
  }

  @Delete(':id')
  async deleteProtectedContent(
    @Param('id') id: string,
  ): Promise<{ message: string }> {
    try {
      await this.contentService.deleteProtectedContent(id);
      return { message: `Content with ID ${id} successfully deleted.` };
    } catch (error) {
      throw new HttpException(
        `Failed to delete content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
