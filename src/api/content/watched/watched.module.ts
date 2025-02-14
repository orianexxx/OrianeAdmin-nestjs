import { Module } from '@nestjs/common';
import { WatchedContentController } from './watched.controller';
import { WatchedContentService } from './watched.service';
import { DatabaseModule } from '../../../database/database.module';
import { TasksModule } from '../../../tasks/tasks.module';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [WatchedContentController],
  providers: [WatchedContentService],
})
export class WatchedContentModule {}
