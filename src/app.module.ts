import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { LoginModule } from './api/auth/login/login.module';
import { LogoutModule } from './api/auth/logout/logout.module';
import { ProtectedUserModule } from './api/users/protected/protected.module';
import { WatchedUserModule } from './api/users/watched/watched.module';
import { ProtectedContentModule } from './api/content/protected/protected.module';
import { WatchedContentModule } from './api/content/watched/watched.module';
import { MatchedModule } from './api/content/matched/matched.module';

@Module({
  imports: [
    AuthModule,
    LoginModule,
    LogoutModule,
    ProtectedUserModule,
    WatchedUserModule,
    ProtectedContentModule,
    WatchedContentModule,
    MatchedModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
