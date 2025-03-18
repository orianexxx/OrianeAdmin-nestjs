import { Module } from '@nestjs/common';
import { AiErrorsController } from './ai-errors.controller';
import { AiErrorsService } from './ai-errors.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [AiErrorsController],
  providers: [AiErrorsService],
})
export class AiErrorsModule {}
