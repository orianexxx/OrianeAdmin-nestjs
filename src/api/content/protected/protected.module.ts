import { Module } from '@nestjs/common';
import { ProtectedContentController } from './protected.controller';
import { ProtectedContentService } from './protected.service';
import { DatabaseModule } from '../../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [ProtectedContentController],
  providers: [ProtectedContentService],
})
export class ProtectedContentModule { }
