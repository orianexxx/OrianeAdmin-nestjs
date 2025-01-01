import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt } from 'passport-jwt';
import { SupabaseAuthStrategy } from 'nestjs-supabase-auth';
import { SupabaseService } from '../../database/supabase.service';

@Injectable()
export class SupabaseStrategy extends PassportStrategy(
  SupabaseAuthStrategy,
  'supabase',
) {
  public constructor(private readonly supabaseService: SupabaseService) {
    super({
      supabaseUrl: process.env.SUPABASE_URL,
      supabaseKey: process.env.SUPABASE_KEY,
      supabaseOptions: { auth: { persistSession: false } },
      supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET,
      extractor: ExtractJwt.fromAuthHeaderAsBearerToken(),
    });
  }

  async validate(): Promise<any> {
    try {
      const supabase = this.supabaseService.getClient();
      if (!supabase) {
        throw new Error('Supabase client is not initialized');
      }

      const { data, error } = await supabase.auth.getUser();

      if (error) {
        throw new UnauthorizedException('Supabase validation failed');
      }

      if (!data.user) {
        throw new UnauthorizedException('No user found');
      }
      return data.user;
    } catch (err) {
      console.error('Error en el método validate:', err.message);
      throw err;
    }
  }
}
