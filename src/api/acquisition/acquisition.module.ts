import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcquisitionController } from './acquisition.controller';
import { AcquisitionService } from './acquisition.service';
import { AwsModule } from '../../aws/aws.module';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { GlobalEvent } from '../../entities/global-events.entity';

@Module({
  imports: [TypeOrmModule.forFeature([OrianeUser, GlobalEvent]), AwsModule],
  controllers: [AcquisitionController],
  providers: [AcquisitionService],
  exports: [AcquisitionService],
})
export class AcquisitionModule {}
