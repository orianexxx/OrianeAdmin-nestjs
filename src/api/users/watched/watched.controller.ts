import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { WatchedUsersService } from './watched.service';

@Controller('api/users/watched')
export class WatchedUsersController {
  constructor(private readonly usersService: WatchedUsersService) {}

  @Get()
  async getAllWatchedUsers() {
    return await this.usersService.getAllWatchedUsers();
  }

  @Get(':id')
  async getWatchedUserById(@Param('id') id: string) {
    return await this.usersService.getWatchedUserById(id);
  }

  @Post()
  async createWatchedUser(@Body() user: any) {
    return await this.usersService.createWatchedUser(user);
  }

  @Put(':id')
  async updateWatchedUser(@Param('id') id: string, @Body() user: any) {
    return await this.usersService.updateWatchedUser(id, user);
  }

  @Delete(':id')
  async deleteWatchedUser(@Param('id') id: string) {
    return await this.usersService.deleteWatchedUser(id);
  }
}
