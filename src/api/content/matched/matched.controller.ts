import { Controller, Get } from '@nestjs/common';
import { MatchedContentService } from './matched.service';

@Controller('api/content/matched')
export class MatchedContentController {
  constructor(private readonly contentService: MatchedContentService) {}

  @Get()
  async getMatches() {
    return await this.contentService.getMatches();
  }
}
