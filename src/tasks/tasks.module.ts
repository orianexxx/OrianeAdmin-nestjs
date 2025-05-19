import * as https from 'https';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { DatabaseModule } from '../database/database.module';
import { ProfileCollectorService } from '../tasks/profile/profileCollector.service';
import { HandleSchedulerService } from './handles/handle-scheduler.service';
import { HandlesService } from '../api/handles/handles.service';
import { ContentSchedulerService } from './content/content-scheduler.service';
import { SupabaseService } from '../database/database.service';
import { HikerApiClientService } from 'src/api/hiker-api-client/hikerApiClient.service';
import { ContentService } from 'src/api/content/content.service';
import { FramesExtractionService } from 'src/api/extraction/frames/frames.service';
import { ProfileCollectorController } from './profile/profileCollector.controller';
import { HandlesController } from '../api/handles/handles.controller';
import { HandleSchedulerController } from './handles/handle-scheduler.controller';
import { ContentController } from 'src/api/content/content.controller';

@Module({
  imports: [
    DatabaseModule,
    HttpModule.register({
      httpsAgent: new https.Agent({
        rejectUnauthorized: false,
      }),
    }),
  ],
  providers: [
    HikerApiClientService,
    SupabaseService,
    ContentService,
    ProfileCollectorService,
    HandleSchedulerService,
    HandlesService,
    ContentSchedulerService,
    FramesExtractionService,
  ],
  controllers: [
    HandleSchedulerController,
    ProfileCollectorController,
    HandlesController,
    ContentController,
  ],
  exports: [
    ProfileCollectorService,
    SupabaseService,
    HikerApiClientService,
    HandleSchedulerService,
    HandlesService,
    ContentSchedulerService,
    ContentService,
  ],
})
export class TasksModule {}
