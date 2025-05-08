import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { TasksModule } from '../../tasks/tasks.module';
import { AwsModule } from '../../aws/aws.module';
import { OpenSearchController } from './opensearch.controller';
import { OpenSearchService } from './opensearch.service';

@Module({
  imports: [DatabaseModule, TasksModule, AwsModule],
  controllers: [OpenSearchController],
  providers: [OpenSearchService],
})
export class OpenSearchModule {}
