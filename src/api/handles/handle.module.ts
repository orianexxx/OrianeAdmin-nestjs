import { Module } from '@nestjs/common';
import { HandleController } from './handle.controller';
import { HandleService } from './handle.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [HandleController],
  providers: [HandleService],
})
export class HandleModule {}
