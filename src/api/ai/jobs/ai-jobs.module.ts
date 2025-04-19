import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { AiJobsController } from './ai-jobs.controller';
import { AiJobsService } from './ai-jobs.service';
import { AiJobRunnerService } from './ai-jobs.runjob';
import { DatabaseModule } from '../../../database/database.module';
import { AiJobsProcessor } from './ai-jobs.processor';
import { AwsModule } from '../../../aws/aws.module';
import { TasksModule } from '../../../tasks/tasks.module';

@Module({
  imports: [
    DatabaseModule,
    TasksModule,
    AwsModule,
    BullModule.registerQueue({
      name: 'aiJobsQueue',
    }),
  ],
  controllers: [AiJobsController],
  providers: [AiJobsService, AiJobRunnerService, AiJobsProcessor],
})
export class AiJobsModule {}
