import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { SupabaseStrategy } from '../auth/supabase/supabase.strategy';
import { UserController } from '../api/auth/user/user.controller';
import { DatabaseModule } from '../database/database.module';
import { SupabaseService } from '../database/supabase.service';

@Module({
  imports: [PassportModule, DatabaseModule],
  controllers: [UserController],
  providers: [SupabaseStrategy, SupabaseService],
  exports: [SupabaseStrategy, SupabaseService],
})
export class AuthModule { }
