import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { TasksModule } from '../../../tasks/tasks.module';
import { FramesExtractionController } from './frames.controller';
import { FramesExtractionService } from './frames.service';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [FramesExtractionController],
  providers: [FramesExtractionService],
})
export class FramesExtractionModule {}
