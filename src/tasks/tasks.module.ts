import { Module } from '@nestjs/common';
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
import { ContentSchedulerService } from './content/content-scheduler.service';
import { ProtectedContentService } from 'src/api/content/protected/protected.service';
import { ContentSchedulerController } from './content/content-scheduler.controller';
import { ContentCollectorController } from './collector/contentCollector.controller';
import { ProtectedContentController } from 'src/api/content/protected/protected.controller';
import { ContentCollectorService } from './collector/contentCollector.service';
import { SupabaseService } from 'src/database/supabase.service';

@Module({
  imports: [HikerApiClientModule, DatabaseModule],
  providers: [
    SupabaseService,
    ProtectedContentService,
    ProfileCollectorService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandleService,
    ContentSchedulerService,
    ContentCollectorService,
    ProtectedContentService,
  ],
  controllers: [
    HandleSchedulerController,
    ProfileCollectorController,
    HandleController,
    ContentSchedulerController,
    ContentCollectorController,
    ProtectedContentController,
  ],
  exports: [
    ProfileCollectorService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandleService,
    ContentSchedulerService,
    ContentCollectorService,
  ],
})
export class TasksModule {}
