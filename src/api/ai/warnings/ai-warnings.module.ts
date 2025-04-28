import { Module } from '@nestjs/common';
import { AiWarningsController } from './ai-warnings.controller';
import { AiWarningsService } from './ai-warnings.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [AiWarningsController],
  providers: [AiWarningsService],
})
export class AiWarningsModule {}
