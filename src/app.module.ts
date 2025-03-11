import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { Module, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { memoryStorage } from 'multer';
import { AuthModule } from './auth/auth.module';
import { LoginModule } from './api/auth/login/login.module';
import { LogoutModule } from './api/auth/logout/logout.module';
import { InstagramUserModule } from './api/users/instagram/insta_profile.module';
import { ProtectedContentModule } from './api/content/protected/protected.module';
import { WatchedContentModule } from './api/content/watched/watched.module';
import { AiJobsModule } from './api/ai/jobs/ai-jobs.module';
import { AiResultsModule } from './api/ai/results/ai-results.module';
import { AiErrorsModule } from './api/ai/errors/ai-errors.module';
import { TasksModule } from './tasks/tasks.module';
import { LoggerMiddleware } from './middleware/logger.middleware';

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
    ProtectedContentModule,
    WatchedContentModule,
    AiJobsModule,
    AiResultsModule,
    AiErrorsModule,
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
