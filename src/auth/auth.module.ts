import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { SupabaseStrategy } from '../auth/supabase/supabase.strategy';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { UserController } from '../api/auth/user/user.controller';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../database/database.module';
import { SupabaseService } from '../database/supabase.service';

@Module({
  imports: [
    PassportModule,
    DatabaseModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('SUPABASE_JWT_SECRET'),
        signOptions: { expiresIn: '1y' },
      }),
    }),
  ],
  controllers: [UserController],
  providers: [SupabaseStrategy, SupabaseService],
  exports: [SupabaseStrategy, SupabaseService],
})
export class AuthModule {}
