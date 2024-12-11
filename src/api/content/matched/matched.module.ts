import { Module } from '@nestjs/common';
import { MatchedController } from './matched.controller';
import { MatchedService } from './matched.service';

@Module({
  controllers: [MatchedController],
  providers: [MatchedService]
})
export class MatchedModule {}
