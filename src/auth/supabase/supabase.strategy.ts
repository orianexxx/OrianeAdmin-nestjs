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
    console.log('SupabaseStrategy inicializado correctamente');
  }

  async validate(): Promise<any> {
    try {
      console.log('Entrando al método validate');
      const supabase = this.supabaseService.getClient();
      if (!supabase) {
        console.error('Supabase client no está inicializado');
        throw new Error('Supabase client is not initialized');
      }

      const { data, error } = await supabase.auth.getUser();

      if (error) {
        console.error('Error en supabase.auth.getUser:', error.message);
        throw new UnauthorizedException('Supabase validation failed');
      }

      if (!data.user) {
        console.warn('No se encontró un usuario en el token');
        throw new UnauthorizedException('No user found');
      }

      console.log(
        `Usuario validado correctamente: ${JSON.stringify(data.user)}`,
      );
      return data.user;
    } catch (err) {
      console.error('Error en el método validate:', err.message);
      throw err;
    }
  }
}
