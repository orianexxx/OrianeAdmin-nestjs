import { Module } from '@nestjs/common';
import { AcquisitionModule } from './acquisition/acquisition.module';
import { AiErrorsModule } from './ai/errors/ai-errors.module';
import { AiJobsModule } from './ai/jobs/ai-jobs.module';
import { AiResultsModule } from './ai/results/ai-results.module';
import { AiWarningsModule } from './ai/warnings/ai-warnings.module';
import { ContentModule } from './content/content.module';
import { EmbeddingsModule } from './extraction/embeddings/embeddings.module';
import { FramesExtractionModule } from './extraction/frames/frames.module';
import { HandlesModule } from './handles/handles.module';
import { HikerApiClientModule } from './hiker-api-client/hiker-api-client.module';
import { OpenSearchModule } from './opensearch/opensearch.module';
import { InstagramProfileModule } from './users/instagram/insta-profiles.module';

@Module({
  imports: [
    AcquisitionModule,
    AiErrorsModule,
    AiJobsModule,
    AiResultsModule,
    AiWarningsModule,
    ContentModule,
    EmbeddingsModule,
    FramesExtractionModule,
    HandlesModule,
    HikerApiClientModule,
    OpenSearchModule,
    InstagramProfileModule,
  ],
  controllers: [],
  providers: [],
  exports: [],
})
export class ApiModule {}
