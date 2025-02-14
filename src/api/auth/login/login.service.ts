import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class LoginService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async login(email: string, password: string): Promise<any> {
    if (!email || !password) {
      return {
        success: false,
        statusCode: 400,
        message: 'Validation error',
        errors: {
          email: !email ? 'Email is required' : undefined,
          password: !password ? 'Password is required' : undefined,
        },
      };
    }

    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return {
        success: false,
        statusCode: 401,
        message: 'Invalid email or password',
      };
    }

    if (!data.session?.access_token) {
      return {
        success: false,
        statusCode: 500,
        message: 'Authentication failed: No token received',
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        access_token: data.session.access_token,
        user: data.user,
      },
    };
  }

  async register(
    email: string,
    password: string,
  ): Promise<{
    success: boolean;
    statusCode: number;
    message: string;
    errors?: Record<string, string>;
  }> {
    if (!email || !password) {
      return {
        success: false,
        statusCode: 400,
        message: 'Validation error',
        errors: {
          email: !email ? 'Email is required' : undefined,
          password: !password ? 'Password is required' : undefined,
        },
      };
    }

    const supabase = this.supabaseService.getClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      return {
        success: false,
        statusCode: 400,
        message: error.message,
      };
    }

    return {
      success: true,
      statusCode: 201,
      message: 'User registered successfully. Please verify your email.',
    };
  }

  async recoverPassword(
    email: string,
  ): Promise<{ success: boolean; statusCode: number; message: string }> {
    if (!email) {
      return {
        success: false,
        statusCode: 400,
        message: 'Email is required',
      };
    }

    const supabase = this.supabaseService.getClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      return {
        success: false,
        statusCode: 404,
        message: 'This email does not exist in the database',
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Password recovery email sent. Please check your email.',
    };
  }
}
