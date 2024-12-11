import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedUsersService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getAllUsers(): Promise<any[]> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.from('protected_users').select('*');

    if (error) throw new Error(error.message);
    return data;
  }
}
