import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { AwsModule } from '../../../aws/aws.module';
import { AiJobsController } from './ai-jobs.controller';
import { AiJobsService } from './ai-jobs.service';
import { AiJob } from '../../../entities/ai-jobs.entity';
import { AiJobsRun } from '../../../entities/ai-jobs-run.entity';
import { InstaContent } from '../../../entities/content.entity';
import { AiError } from '../../../entities/ai-errors.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiJob, AiJobsRun, InstaContent, AiError]),
    AwsModule,
    BullModule.registerQueue({ name: 'aiJobsQueue' }),
  ],
  controllers: [AiJobsController],
  providers: [AiJobsService],
  exports: [AiJobsService],
})
export class AiJobsModule {}
