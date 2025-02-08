import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { CronService } from './watcher.service';

@Module({
  imports: [ScheduleModule.forRoot(), HttpModule],
  providers: [CronService],
})
export class CronModule {}
