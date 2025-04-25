import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';

import { DatabaseModule } from '../../../database/database.module';
import { AwsModule } from '../../../aws/aws.module';
import { TasksModule } from '../../../tasks/tasks.module';

import { AiJobsController } from './ai-jobs.controller';
import { AiJobsService } from './ai-jobs.service';
import { AiJobRunnerService } from './ai-jobs.runjob';
import { AiJobsProcessor } from './ai-jobs.processor';
import { AwsSqsService } from '../../../aws/aws.sqs.service';

@Module({
  imports: [
    ConfigModule, // ← make sure ConfigService is available
    DatabaseModule,
    TasksModule,
    AwsModule,
    BullModule.registerQueue({ name: 'aiJobsQueue' }),
  ],
  controllers: [AiJobsController],
  providers: [
    // Override the default AwsSqsService with a fully‐initialized one
    {
      provide: AwsSqsService,
      useFactory: async (config: ConfigService) => {
        const queueUrl = config.get<string>('AWS_SSCD_MODEL_URL');
        if (!queueUrl) {
          throw new Error('Missing AWS_SSCD_MODEL_URL in environment');
        }
        const svc = new AwsSqsService(config, queueUrl);
        await svc.onModuleInit();
        return svc;
      },
      inject: [ConfigService],
    },
    AiJobsService,
    AiJobRunnerService,
    AiJobsProcessor,
  ],
})
export class AiJobsModule {}
