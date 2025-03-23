import { Module } from '@nestjs/common';
import { AiJobsController } from './ai-jobs.controller';
import { AiJobsService } from './ai-jobs.service';
import { DatabaseModule } from '../../../database/database.module';
import { AwsModule } from '../../../aws/aws.module';

@Module({
  imports: [DatabaseModule, AwsModule],
  controllers: [AiJobsController],
  providers: [AiJobsService],
})
export class AiJobsModule {}
