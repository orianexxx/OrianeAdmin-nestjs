import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { ProtectedContentService } from './protected.service';

@Controller('api/content/protected')
export class ProtectedContentController {
  constructor(private readonly contentService: ProtectedContentService) {}

  @Get()
  async getAllProtectedContent() {
    return await this.contentService.getAllProtectedContent();
  }

  @Get(':id')
  async getProtectedContentById(@Param('id') id: string) {
    return await this.contentService.getProtectedContentById(id);
  }

  @Post()
  async createProtectedContent(@Body() content: any) {
    return await this.contentService.createProtectedContent(content);
  }

  @Put(':id')
  async updateProtectedContent(@Param('id') id: string, @Body() content: any) {
    return await this.contentService.updateProtectedContent(id, content);
  }

  @Delete(':id')
  async deleteProtectedContent(@Param('id') id: string) {
    return await this.contentService.deleteProtectedContent(id);
  }
}
