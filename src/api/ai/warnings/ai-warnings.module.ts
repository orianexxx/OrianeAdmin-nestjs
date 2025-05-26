import { Module } from '@nestjs/common';
import { AiWarningsController } from './ai-warnings.controller';
import { AiWarningsService } from './ai-warnings.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiWarning } from '../../../entities/ai-warnings.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AiWarning])],
  controllers: [AiWarningsController],
  providers: [AiWarningsService],
  exports: [AiWarningsService],
})
export class AiWarningsModule {}
