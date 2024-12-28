import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class LoginService {
  constructor(private readonly supabaseService: SupabaseService) { }

  async login(email: string, password: string): Promise<any> {
    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!data.session?.access_token) {
      throw new UnauthorizedException(
        'Authentication failed: No token received',
      );
    }

    return {
      access_token: data.session.access_token,
      user: data.user,
    };
  }
}
