import { Controller, Get, Query } from '@nestjs/common';
import { HikerApiClientService } from 'src/tasks/hiker-api-client/hikerApiClient.service';

@Controller('tasks/hiker-api-client')
export class HikerController {
  constructor(private readonly hikerApiService: HikerApiClientService) {}

  @Get('profile')
  async getProfile(@Query('username') username: string) {
    return this.hikerApiService.getUserByUsername(username);
  }

  @Get('medias')
  async getMedias(
    @Query('userId') userId: string,
    @Query('amount') amount?: number,
  ) {
    return this.hikerApiService.getUserMedias(userId, amount);
  }
}
