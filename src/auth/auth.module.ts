import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { SupabaseStrategy } from 'src/auth/supabase/supabase.strategy';
import { UserController } from 'src/api/auth/user/user.controller';
import { DatabaseModule } from 'src/database/database.module';
import { SupabaseService } from 'src/database/supabase.service';
import { HttpAuthGuard } from 'src/guard/http-auth.guard';

@Module({
  imports: [PassportModule, DatabaseModule],
  controllers: [UserController],
  providers: [SupabaseStrategy, SupabaseService, HttpAuthGuard],
  exports: [SupabaseStrategy, SupabaseService, HttpAuthGuard],
})
export class AuthModule {}
