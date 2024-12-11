import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class WatchedUsersService {
  constructor(private readonly db: SupabaseService) {}

  async getAllWatchedUsers(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('watched_users').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async getWatchedUserById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_users')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async createWatchedUser(user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_users')
      .insert(user)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async updateWatchedUser(id: string, user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_users')
      .update(user)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async deleteWatchedUser(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('watched_users')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
