import { Module } from '@nestjs/common';
import { AcquisitionController } from './acquisition.controller';
import { AcquisitionService } from './acquisition.service';
import { DatabaseModule } from '../../database/database.module';
import { TasksModule } from '../../tasks/tasks.module';

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [AcquisitionController],
  providers: [AcquisitionService],
})
export class AcquisitionModule {}
