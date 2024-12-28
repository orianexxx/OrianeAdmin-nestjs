import { Module } from '@nestjs/common';
import { MatchedContentController } from './matched.controller';
import { MatchedContentService } from './matched.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [MatchedContentController],
  providers: [MatchedContentService],
})
export class MatchedModule { }
