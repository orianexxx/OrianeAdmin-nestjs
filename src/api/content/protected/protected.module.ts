import { Module } from '@nestjs/common';
import { ProtectedContentController } from './protected.controller';
import { ProtectedContentService } from './protected.service';
import { DatabaseModule } from '../../../database/database.module';
import { TasksModule } from '../../../tasks/tasks.module';
import { HikerApiClientModule } from '../../../api/hiker-api-client/hikerApiClient.module';

@Module({
  imports: [DatabaseModule, TasksModule, HikerApiClientModule],
  controllers: [ProtectedContentController],
  providers: [ProtectedContentService],
})
export class ProtectedContentModule {}
