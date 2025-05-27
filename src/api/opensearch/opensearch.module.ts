import { Module } from '@nestjs/common';
import { AwsModule } from '../../aws/aws.module';
import { OpenSearchController } from './opensearch.controller';
import { OpenSearchService } from './opensearch.service';

@Module({
  imports: [AwsModule],
  controllers: [OpenSearchController],
  providers: [OpenSearchService],
  exports: [OpenSearchService],
})
export class OpenSearchModule {}
