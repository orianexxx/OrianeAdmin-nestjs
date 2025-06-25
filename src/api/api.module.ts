import { Module } from '@nestjs/common';
import { AcquisitionModule } from './acquisition/acquisition.module';
import { AiErrorsModule } from './ai/errors/ai-errors.module';
import { AiJobsModule } from './ai/jobs/ai-jobs.module';
import { AiResultsModule } from './ai/results/ai-results.module';
import { AiWarningsModule } from './ai/warnings/ai-warnings.module';
import { ContentModule } from './content/content.module';
import { ExtractionModule } from './extraction/extraction.module';
import { HandlesModule } from './handles/handles.module';
import { HikerApiClientModule } from './hiker-api-client/hiker-api-client.module';
import { InstagramProfileModule } from './users/instagram/insta-profiles.module';
import { OpenSearchModule } from './opensearch/opensearch.module';
import { QdrantModule } from './qdrant/qdrant.module';

@Module({
  imports: [
    AcquisitionModule,
    AiErrorsModule,
    AiJobsModule,
    AiResultsModule,
    AiWarningsModule,
    ContentModule,
    ExtractionModule,
    HandlesModule,
    HikerApiClientModule,
    InstagramProfileModule,
    OpenSearchModule,
    QdrantModule,
  ],
  controllers: [],
  providers: [],
  exports: [],
})
export class ApiModule {}
