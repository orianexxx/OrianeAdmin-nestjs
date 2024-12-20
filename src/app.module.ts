import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { LoginModule } from './api/auth/login/login.module';
import { LogoutModule } from './api/auth/logout/logout.module';
import { ProtectedUserModule } from './api/users/protected/protected.module';
import { WatchedUserModule } from './api/users/watched/watched.module';
import { ProtectedContentModule } from './api/content/protected/protected.module';
import { WatchedContentModule } from './api/content/watched/watched.module';
import { MatchedModule } from './api/content/matched/matched.module';
import { TasksModule } from './tasks/tasks.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    AuthModule,
    LoginModule,
    LogoutModule,
    ProtectedUserModule,
    WatchedUserModule,
    ProtectedContentModule,
    WatchedContentModule,
    MatchedModule,
    TasksModule,
  ],
})
export class AppModule {}
