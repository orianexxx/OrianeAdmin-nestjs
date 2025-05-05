import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { TasksModule } from '../../../tasks/tasks.module';
import { AwsModule } from '../../../aws/aws.module';
import { EmbeddingsController } from './embeddings.controller';
import { EmbeddingsService } from './embeddings.service';

@Module({
  imports: [DatabaseModule, TasksModule, AwsModule],
  controllers: [EmbeddingsController],
  providers: [EmbeddingsService],
})
export class EmbeddingsModule {}
