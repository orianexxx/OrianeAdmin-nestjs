import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '../../../database/database.module';
import { FramesExtractionController } from './frames.controller';
import { FramesExtractionService } from './frames.service';
import { InstaContent } from 'src/entities/content.entity';
import { GlobalEvent } from 'src/entities/global-events.entity';
import { AwsModule } from 'src/aws/aws.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InstaContent, GlobalEvent]),
    DatabaseModule,
    AwsModule,
  ],
  controllers: [FramesExtractionController],
  providers: [FramesExtractionService],
  exports: [FramesExtractionService],
})
export class FramesExtractionModule {}
