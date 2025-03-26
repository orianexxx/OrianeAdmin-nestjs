import { Module } from '@nestjs/common';
import { FramesExtractorController } from './frames.controller';
import { FramesExtractorService } from './frames.service';
import { DatabaseModule } from '../../database/database.module';
import { TasksModule } from '../../tasks/tasks.module';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [FramesExtractorController],
  providers: [FramesExtractorService],
})
export class FramesExtractorModule {}
