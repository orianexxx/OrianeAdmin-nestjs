import * as https from 'https';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { HikerApiClientModule } from '../api/hiker-api-client/hikerApiClient.module';
import { DatabaseModule } from '../database/database.module';
import { ProfileCollectorService } from '../tasks/profile/profileCollector.service';
import { MetricsService } from './metrics/metrics.service';
import { EngagementService } from './engagement/engagement.service';
import { OnboardingUtilsService } from '../utils/onboarding-utils.service';
import { JobManagerService } from '../api/logs/log-manager.service';
import { HandleSchedulerController } from './handles/handle-scheduler.controller';
import { HandleSchedulerService } from './handles/handle-scheduler.service';
import { ProfileCollectorController } from './profile/profileCollector.controller';
import { HandleController } from '../api/handles/handle.controller';
import { HandleService } from '../api/handles/handle.service';
import { ProtectedContentService } from '../api/content/protected/protected.service';
import { ContentSchedulerService } from './content/content-scheduler.service';
import { ContentSchedulerController } from './content/content-scheduler.controller';
import { ContentCollectorService } from './collector/contentCollector.service';
import { ContentCollectorController } from './collector/contentCollector.controller';
import { ProtectedContentController } from '../api/content/protected/protected.controller';
import { SupabaseService } from '../database/supabase.service';
import { WatchedContentService } from '../api/content/watched/watched.service';
import { WatchedContentController } from '../api/content/watched/watched.controller';
import { WatcherService } from './watcher/watcher.service';
import { HikerApiClientService } from 'src/api/hiker-api-client/hikerApiClient.service';
import { ContentService } from 'src/api/content/content.service';
import { ContentController } from 'src/api/content/content.controller';
import { ContentCollectorTestService } from './collector/contentCollectorTest.service';
import { ContentCollectorTestController } from './collector/contentCollectorTest.controller';

@Module({
  imports: [
    HikerApiClientModule,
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
    ProtectedContentService,
    ContentService,
    ProfileCollectorService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandleService,
    ContentSchedulerService,
    ContentCollectorService,
    ContentCollectorTestService,
    WatchedContentService,
    ProtectedContentService,
    WatcherService,
  ],
  controllers: [
    HandleSchedulerController,
    ProfileCollectorController,
    HandleController,
    ContentSchedulerController,
    ContentCollectorController,
    ContentCollectorTestController,
    ContentController,
    ProtectedContentController,
    WatchedContentController,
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
    HandleService,
    ContentSchedulerService,
    ContentCollectorTestService,
    ContentCollectorService,
    WatchedContentService,
    ContentService,
  ],
})
export class TasksModule {}
