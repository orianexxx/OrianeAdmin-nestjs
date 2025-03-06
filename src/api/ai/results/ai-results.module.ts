import { Module } from '@nestjs/common';
import { AiResultsController } from './ai-results.controller';
import { AiResultsService } from './ai-results.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [AiResultsController],
  providers: [AiResultsService],
})
export class AiResultsModule {}
