import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiResultsController } from './ai-results.controller';
import { AiResultsService } from './ai-results.service';
import { DatabaseModule } from '../../../database/database.module';
import { AiResult } from '../../../entities/ai-results.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AiResult]), DatabaseModule],
  controllers: [AiResultsController],
  providers: [AiResultsService],
  exports: [AiResultsService],
})
export class AiResultsModule {}
