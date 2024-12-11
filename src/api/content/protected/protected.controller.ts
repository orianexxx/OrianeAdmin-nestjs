import { Controller, Get, Post, Body } from '@nestjs/common';
import { ProtectedContentService } from './protected.service';

@Controller('api/content/protected')
export class ProtectedContentController {
  constructor(private readonly contentService: ProtectedContentService) {}

  @Get()
  async getAllProtectedContent() {
    return await this.contentService.getAllProtectedContent();
  }

  @Post()
  async createProtectedContent(@Body() content: any) {
    return await this.contentService.createProtectedContent(content);
  }
}
