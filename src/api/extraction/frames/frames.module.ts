import { Module } from '@nestjs/common';
import { FramesExtractionController } from './frames.controller';
import { FramesExtractionService } from './frames.service';
import { DatabaseModule } from '../../../database/database.module';
import { TasksModule } from '../../../tasks/tasks.module';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [FramesExtractionController],
  providers: [FramesExtractionService],
})
export class FramesExtractionModule {}
