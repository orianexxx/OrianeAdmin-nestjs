import { Module } from '@nestjs/common';
import { InstaProfilesController } from './insta-profiles.controller';
import { InstaProfilesService } from './insta-profiles.service';
import { ProfileCollectorController } from './profile-collector.controller';
import { ProfileCollectorService } from './profile-collector.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InstaProfile } from '../../../entities/insta-profiles.entity';
import { OrianeUser } from '../../../entities/oriane-user.entity';
import { HikerApiClientModule } from '../../hiker-api-client/hiker-api-client.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InstaProfile, OrianeUser]),
    HikerApiClientModule,
  ],
  controllers: [InstaProfilesController, ProfileCollectorController],
  providers: [InstaProfilesService, ProfileCollectorService],
  exports: [InstaProfilesService, ProfileCollectorService],
})
export class InstagramProfileModule {}
