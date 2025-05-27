import { Module } from '@nestjs/common';
import { HandlesController } from './handles.controller';
import { HandlesService } from './handles.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrianeUser } from 'src/entities/oriane-user.entity';
import { InstaContent } from 'src/entities/content.entity';
import { InstaProfile } from 'src/entities/insta-profiles.entity';
import { InstagramProfileModule } from '../users/instagram/insta-profiles.module';
import { HandleSchedulerController } from './handle-scheduler.controller';
import { HandleSchedulerService } from './handle-scheduler.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrianeUser, InstaContent, InstaProfile]),
    InstagramProfileModule,
  ],
  controllers: [HandlesController, HandleSchedulerController],
  providers: [HandlesService, HandleSchedulerService],
  exports: [HandlesService, HandleSchedulerService],
})
export class HandlesModule {}
