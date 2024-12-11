import { Controller, Get, Post, Body } from '@nestjs/common';
import { WatchedUsersService } from './watched.service';

@Controller('api/users/watched')
export class WatchedUsersController {
  constructor(private readonly watchedUsersService: WatchedUsersService) {}

  @Get()
  async getAllWatchedUsers() {
    return await this.watchedUsersService.getAllWatchedUsers();
  }

  @Post()
  async createWatchedUser(@Body() user: any) {
    return await this.watchedUsersService.createWatchedUser(user);
  }
}
