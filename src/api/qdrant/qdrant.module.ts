import { Module } from '@nestjs/common';
import { AwsModule } from '../../aws/aws.module';
import { OpenSearchController } from './qdrant.controller';
import { OpenSearchService } from './qdrant.service';

@Module({
  imports: [AwsModule],
  controllers: [OpenSearchController],
  providers: [OpenSearchService],
  exports: [OpenSearchService],
})
export class OpenSearchModule {}
