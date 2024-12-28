import { Module } from '@nestjs/common';
import { InstaProfilesController } from 'src/api/users/instagram/insta_profile.controller';
import { InstaProfilesService } from 'src/api/users/instagram/insta_profile.service';
import { DatabaseModule } from 'src/database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [InstaProfilesController],
  providers: [InstaProfilesService],
})
export class InstagramUserModule {}
