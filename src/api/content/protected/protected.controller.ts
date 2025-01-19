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
  DefaultValuePipe,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ProtectedContentService } from './protected.service';

@Controller('api/content/protected')
export class ProtectedContentController {
  constructor(private readonly contentService: ProtectedContentService) {}

  @Get('/all')
  async getAllProtectedContent() {
    try {
      return await this.contentService.getAllProtectedContent();
    } catch (error) {
      throw new HttpException(
        `Error fetching protected content: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get()
  async getProtectedContentById(
    @Query('userId', ParseIntPipe) userId: number,
    @Query('searchTerm') searchTerm: string = '',
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    if (!userId) {
      throw new BadRequestException('userId is required');
    }

    return await this.contentService.getAllProtectedContentById(
      userId,
      searchTerm,
      offset,
      limit,
    );
  }

  @Post()
  async createProtectedContent(@Body() content: any) {
    if (!content || !content.user_id || !content.caption) {
      throw new BadRequestException('Content must include user_id and caption');
    }

    return await this.contentService.createProtectedContent(content);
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
