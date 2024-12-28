import { Controller, Get, Query } from '@nestjs/common';
import { HikerApiClientService } from 'src/api/hiker-api-client/hikerApiClient.service';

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

  @Get('stories')
  async getStories(@Query('username') username: string) {
    return this.hikerApiService.getUserStories(username);
  }

  @Get('highlights')
  async getHighlights(@Query('userId') userId: string) {
    return this.hikerApiService.getUserHighlights(userId);
  }

  @Get('followers')
  async getFollowers(
    @Query('userId') userId: string,
    @Query('amount') amount?: number,
  ) {
    return this.hikerApiService.getUserFollowers(userId, amount);
  }

  @Get('following')
  async getFollowing(
    @Query('userId') userId: string,
    @Query('amount') amount?: number,
  ) {
    return this.hikerApiService.getUserFollowing(userId, amount);
  }
}
