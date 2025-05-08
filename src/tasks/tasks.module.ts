import * as https from 'https';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { DatabaseModule } from '../database/database.module';
import { ProfileCollectorService } from '../tasks/profile/profileCollector.service';
import { MetricsService } from './engagement/metrics/metrics.service';
import { EngagementService } from './engagement/engagement.service';
import { OnboardingUtilsService } from '../utils/onboarding-utils.service';
import { JobManagerService } from '../api/logs/log-manager.service';
import { HandleSchedulerService } from './handles/handle-scheduler.service';
import { HandlesService } from '../api/handles/handles.service';
import { ContentSchedulerService } from './content/content-scheduler.service';
import { ContentCollectorService } from './collector/contentCollector.service';
import { SupabaseService } from '../database/supabase.service';
import { HikerApiClientService } from 'src/api/hiker-api-client/hikerApiClient.service';
import { ContentService } from 'src/api/content/content.service';
import { FramesExtractionService } from 'src/api/extraction/frames/frames.service';
import { ContentCollectorTestService } from './collector/contentCollectorTest.service';
import { ProfileCollectorController } from './profile/profileCollector.controller';
import { HandlesController } from '../api/handles/handles.controller';
import { HandleSchedulerController } from './handles/handle-scheduler.controller';
import { ContentSchedulerController } from './content/content-scheduler.controller';
import { ContentCollectorController } from './collector/contentCollector.controller';
import { ContentController } from 'src/api/content/content.controller';
import { ContentCollectorTestController } from './collector/contentCollectorTest.controller';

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
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandlesService,
    ContentSchedulerService,
    ContentCollectorService,
    ContentCollectorTestService,
    FramesExtractionService,
  ],
  controllers: [
    HandleSchedulerController,
    ProfileCollectorController,
    HandlesController,
    ContentSchedulerController,
    ContentCollectorController,
    ContentCollectorTestController,
    ContentController,
  ],
  exports: [
    ProfileCollectorService,
    SupabaseService,
    HikerApiClientService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandlesService,
    ContentSchedulerService,
    ContentCollectorTestService,
    ContentCollectorService,
    ContentService,
  ],
})
export class TasksModule {}
