import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InstaProfilesService } from '../../../api/users/instagram/insta_profile.service';

@ApiTags('Users')
@Controller('users/instagram')
export class InstaProfilesController {
  constructor(private readonly profilesService: InstaProfilesService) {}

  @Get(':username')
  async getProfileByUsername(@Param('username') username: string) {
    return await this.profilesService.getProfileByUsername(username);
  }

  @Get()
  async getAllProfiles(@Query('isCreator') isCreator?: boolean) {
    return await this.profilesService.getAllProfiles(isCreator);
  }

  @Get(':id')
  async getProfileById(@Param('id') id: string) {
    return await this.profilesService.getProfileById(id);
  }

  @Post()
  async createProfile(@Body() profile: any) {
    return await this.profilesService.createProfile(profile);
  }

  @Put(':id')
  async updateProfile(@Param('id') id: string, @Body() profile: any) {
    return await this.profilesService.updateProfile(id, profile);
  }

  @Delete(':id')
  async deleteProfile(@Param('id') id: string) {
    return await this.profilesService.deleteProfile(id);
  }
}
