import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { LoginModule } from './api/auth/login/login.module';
import { LogoutModule } from './api/auth/logout/logout.module';
import { ProtectedModule } from './api/users/protected/protected.module';
import { WatchedModule } from './api/users/watched/watched.module';
import { ProtectedModule } from './api/content/protected/protected.module';
import { WatchedModule } from './api/content/watched/watched.module';
import { MatchedModule } from './api/content/matched/matched.module';

@Module({
  imports: [AuthModule, LoginModule, LogoutModule, ProtectedModule, WatchedModule, MatchedModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
