import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InstaContent } from '../../entities/content.entity';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { AwsModule } from '../../aws/aws.module';
import { HikerApiClientModule } from '../hiker-api-client/hiker-api-client.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InstaContent, OrianeUser]),
    AwsModule,
    HikerApiClientModule,
  ],
  controllers: [ContentController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
