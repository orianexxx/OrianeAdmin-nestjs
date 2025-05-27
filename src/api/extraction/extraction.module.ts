import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ExtractionController } from './extraction.controller';
import { ExtractionService } from './extraction.service';
import { InstaContent } from '../../entities/content.entity';
import { GlobalEvent } from '../../entities/global-events.entity';
import { AwsModule } from '../../aws/aws.module';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InstaContent, GlobalEvent]),
    ConfigModule,
    AwsModule,
    DatabaseModule,
  ],
  controllers: [ExtractionController],
  providers: [ExtractionService],
  exports: [ExtractionService],
})
export class ExtractionModule {}
