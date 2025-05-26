import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { Module, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { memoryStorage } from 'multer';
import { LoggerMiddleware } from './middleware/logger.middleware';
import { AuthModule } from './auth/auth.module';
import { LoginModule } from './api/auth/login/login.module';
import { LogoutModule } from './api/auth/logout/logout.module';
import { InstagramUserModule } from './api/users/instagram/insta_profile.module';
import { HandlesModule } from './api/handles/handles.module';
import { ContentModule } from './api/content/content.module';
import { ExtractionModule } from './api/extraction/extraction.module';
import { CropperModule } from './api/extraction/cropper/cropper.module';
import { FramesModule } from './api/extraction/frames/frames.module';
import { EmbeddingsModule } from './api/extraction/embeddings/embeddings.module';
import { OpenSearchModule } from './api/opensearch/opensearch.module';
import { AcquisitionModule } from './api/acquisition/acquisition.module';
import { AiJobsModule } from './api/ai/jobs/ai-jobs.module';
import { AiResultsModule } from './api/ai/results/ai-results.module';
import { AiErrorsModule } from './api/ai/errors/ai-errors.module';
import { AiWarningsModule } from './api/ai/warnings/ai-warnings.module';
import { HikerApiClientModule } from './api/hiker-api-client/hikerApiClient.module';
import { TasksModule } from './tasks/tasks.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MulterModule.register({
      storage: memoryStorage(),
    }),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
    }),
    AuthModule,
    LoginModule,
    LogoutModule,
    InstagramUserModule,
    HandlesModule,
    ContentModule,
    AcquisitionModule,
    ExtractionModule,
    CropperModule,
    FramesModule,
    EmbeddingsModule,
    OpenSearchModule,
    AiJobsModule,
    AiResultsModule,
    AiErrorsModule,
    AiWarningsModule,
    HikerApiClientModule,
    TasksModule,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .forRoutes({ path: 'handles/upload', method: RequestMethod.POST });
  }
}
