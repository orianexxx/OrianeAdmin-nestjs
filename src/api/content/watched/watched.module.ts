import { Module } from '@nestjs/common';
import { WatchedContentController } from './watched.controller';
import { WatchedContentService } from './watched.service';
import { DatabaseModule } from 'src/database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [WatchedContentController],
  providers: [WatchedContentService],
})
export class WatchedContentModule {}
