import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { CropperController } from './cropper.controller';
import { CropperService } from './cropper.service';

@Module({
  imports: [DatabaseModule],
  controllers: [CropperController],
  providers: [CropperService],
})
export class CropperModule {}
