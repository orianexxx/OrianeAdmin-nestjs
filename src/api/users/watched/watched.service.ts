import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class WatchedUsersService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getAllWatchedUsers(): Promise<any[]> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.from('watched_users').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async createWatchedUser(user: any): Promise<any> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('watched_users')
      .insert(user)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }
}
