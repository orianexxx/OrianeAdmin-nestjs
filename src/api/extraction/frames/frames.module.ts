import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { FramesController } from './frames.controller';
import { FramesService } from './frames.service';

@Module({
  imports: [DatabaseModule],
  controllers: [FramesController],
  providers: [FramesService],
})
export class FramesModule {}
