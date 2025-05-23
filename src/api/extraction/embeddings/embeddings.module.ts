import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { AwsModule } from '../../../aws/aws.module';
import { EmbeddingsController } from './embeddings.controller';
import { EmbeddingsService } from './embeddings.service';

@Module({
  imports: [DatabaseModule, AwsModule],
  controllers: [EmbeddingsController],
  providers: [EmbeddingsService],
})
export class EmbeddingsModule {}
