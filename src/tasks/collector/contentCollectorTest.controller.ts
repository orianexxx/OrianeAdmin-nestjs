import {
  Controller,
  Post,
  Param,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ContentCollectorTestService } from './contentCollectorTest.service';

@Controller('content-test/collector')
export class ContentCollectorTestController {
  constructor(
    private readonly contentCollectorTestService: ContentCollectorTestService,
  ) {}

  @Post('collect/:username')
  async collectReels(@Param('username') username: string) {
    if (!username) {
      throw new HttpException('Username is required', HttpStatus.BAD_REQUEST);
    }

    await this.contentCollectorTestService.collectReels(username);
    return { message: `Reel collection started for ${username}` };
  }
}
