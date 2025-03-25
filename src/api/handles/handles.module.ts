import { Module } from '@nestjs/common';
import { HandlesController } from './handles.controller';
import { HandlesService } from './handles.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [HandlesController],
  providers: [HandlesService],
})
export class HandlesModule {}
