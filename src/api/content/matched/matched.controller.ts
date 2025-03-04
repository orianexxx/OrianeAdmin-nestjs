import { Controller, Get, Post, Body } from '@nestjs/common';
import { MatchedContentService } from './matched.service';

@Controller('content/matched')
export class MatchedContentController {
  constructor(private readonly contentService: MatchedContentService) {}

  @Get('all')
  async getAllMatches() {
    return await this.contentService.getAllMatches();
  }

  @Post()
  async createMatch(@Body() matchData: any) {
    return await this.contentService.createMatch(matchData);
  }
}
