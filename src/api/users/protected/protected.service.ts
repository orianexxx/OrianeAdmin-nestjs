import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedUsersService {
  constructor(private readonly db: SupabaseService) {}

  async getAllUsers(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('protected_users').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async getUserById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async createUser(user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .insert(user)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async updateUser(id: string, user: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_users')
      .update(user)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async deleteUser(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('protected_users')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
