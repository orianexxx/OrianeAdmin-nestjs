import { Controller, Get, Req } from '@nestjs/common';
import { Request } from '@nestjs/common';
import { SupabaseService } from 'src/database/supabase.service';

@Controller('api/auth')
export class UserController {
  constructor(private readonly supabaseService: SupabaseService) {}
  @Get('user')
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async getCurrentUser(@Req() req: Request) {
    try {
      const token = req.headers['authorization'].split(' ')[1];
      if (!token) {
        throw new Error('No token provided in the request');
      }
      const supabase = this.supabaseService.getClient();
      const { data, error } = await supabase.auth.getUser(token);
      if (error) {
        throw new Error(`Error fetching user: ${error.message}`);
      }
      return data.user;
    } catch (error) {
      console.error('Error in getCurrentUser:', error.message);
      throw error;
    }
  }
}
