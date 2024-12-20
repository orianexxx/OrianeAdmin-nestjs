import { Module } from '@nestjs/common';
import { HikerApiClientModule } from 'src/api/hiker-api-client/hikerApiClient.module';
import { DatabaseModule } from 'src/database/database.module';
import { ProfileCollectorService } from 'src/tasks/profile/profileCollector.service';
import { MetricsService } from './metrics/metrics.service';
import { EngagementService } from './engagement/engagement.service';
import { OnboardingUtilsService } from 'src/utils/onboarding-utils.service';
import { JobManagerService } from '../api/logs/log-manager.service';
import { HandleSchedulerController } from './handles/handle-scheduler.controller';
import { HandleSchedulerService } from './handles/handle-scheduler.service';
import { ProfileCollectorController } from './profile/profileCollector.controller';
import { HandleController } from '../api/handles/handle.controller';
import { HandleService } from '../api/handles/handle.service';

@Module({
  imports: [HikerApiClientModule, DatabaseModule],
  providers: [
    ProfileCollectorService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandleService,
  ],
  controllers: [
    HandleSchedulerController,
    ProfileCollectorController,
    HandleController,
  ],
  exports: [
    ProfileCollectorService,
    MetricsService,
    EngagementService,
    OnboardingUtilsService,
    JobManagerService,
    HandleSchedulerService,
    HandleService,
  ],
})
export class TasksModule {}
