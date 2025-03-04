import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { WatcherService } from '../watcher/watcher.service';

@Module({
  imports: [ScheduleModule.forRoot(), HttpModule],
  providers: [WatcherService],
})
export class WatcherModule {}
