import {
  Controller,
  Post,
  Param,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ContentCollectorService } from './contentCollector.service';

@Controller('content/collector')
export class ContentCollectorController {
  constructor(
    private readonly contentCollectorService: ContentCollectorService,
  ) {}

  @Post('collect/:username')
  async collectReels(@Param('username') username: string) {
    if (!username) {
      throw new HttpException('Username is required', HttpStatus.BAD_REQUEST);
    }

    await this.contentCollectorService.collectReels(username);
    return { message: `Reel collection started for ${username}` };
  }
}
