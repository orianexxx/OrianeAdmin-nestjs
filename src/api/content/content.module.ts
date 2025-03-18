import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { DatabaseModule } from '../../database/database.module';
import { TasksModule } from '../../tasks/tasks.module';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [ContentController],
  providers: [ContentService],
})
export class ContentModule {}
