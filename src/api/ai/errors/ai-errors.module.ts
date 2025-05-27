import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiErrorsController } from './ai-errors.controller';
import { AiErrorsService } from './ai-errors.service';
import { AiError } from '../../../entities/ai-errors.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AiError])],
  controllers: [AiErrorsController],
  providers: [AiErrorsService],
  exports: [AiErrorsService],
})
export class AiErrorsModule {}
