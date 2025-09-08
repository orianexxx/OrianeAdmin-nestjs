import { Module } from '@nestjs/common';
import { HandlesController } from './handles.controller';
import { HandlesService } from './handles.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { InstaContent } from '../../entities/content.entity';
import { InstaProfile } from '../../entities/insta-profiles.entity';
import { InstagramProfileModule } from '../users/instagram/insta-profiles.module';
import { HandleSchedulerController } from './handle-scheduler.controller';
import { HandleSchedulerService } from './handle-scheduler.service';
import { AwsModule } from '../../aws/aws.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrianeUser, InstaContent, InstaProfile]),
    InstagramProfileModule,
    AwsModule,
  ],
  controllers: [HandlesController, HandleSchedulerController],
  providers: [HandlesService, HandleSchedulerService],
  exports: [HandlesService, HandleSchedulerService],
})
export class HandlesModule {}
