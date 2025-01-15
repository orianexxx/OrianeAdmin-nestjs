import { Controller, Post, Query } from '@nestjs/common';
import { ContentCollectorService } from './contentCollector.service';

@Controller('content-collector')
export class ContentCollectorController {
  constructor(
    private readonly contentCollectorService: ContentCollectorService,
  ) {}

  @Post('collect')
  async collectContent(@Query('username') username: string) {
    return this.contentCollectorService.collectUserContent(username);
  }
}
