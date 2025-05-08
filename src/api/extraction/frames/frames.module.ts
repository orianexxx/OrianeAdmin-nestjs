import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { FramesExtractionController } from './frames.controller';
import { FramesExtractionService } from './frames.service';

@Module({
  imports: [DatabaseModule],
  controllers: [FramesExtractionController],
  providers: [FramesExtractionService],
})
export class FramesExtractionModule {}
