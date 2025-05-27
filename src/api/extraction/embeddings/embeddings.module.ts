import { Module } from '@nestjs/common';
import { AwsModule } from '../../../aws/aws.module';
import { EmbeddingsController } from './embeddings.controller';
import { EmbeddingsService } from './embeddings.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InstaContent } from 'src/entities/content.entity';

@Module({
  imports: [TypeOrmModule.forFeature([InstaContent]), AwsModule],
  controllers: [EmbeddingsController],
  providers: [EmbeddingsService],
  exports: [EmbeddingsService],
})
export class EmbeddingsModule {}
