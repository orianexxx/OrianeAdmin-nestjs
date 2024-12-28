import { Module } from '@nestjs/common';
import { InstaProfilesController } from '../../../api/users/instagram/insta_profile.controller';
import { InstaProfilesService } from '../../../api/users/instagram/insta_profile.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [InstaProfilesController],
  providers: [InstaProfilesService],
})
export class InstagramUserModule { }
