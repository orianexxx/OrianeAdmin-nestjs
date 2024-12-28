import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class InstaProfilesService {
  constructor(private readonly db: SupabaseService) {}

  async getAllProfiles(isCreator?: boolean): Promise<any[]> {
    const supabase = this.db.getClient();
    const query = supabase.from('insta_profiles').select('*');

    if (isCreator !== undefined) {
      query.eq('is_creator', isCreator);
    }

    const { data, error } = await query;

    if (error) throw new Error(error.message);
    return data;
  }

  async getProfileByUsername(username: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_profiles')
      .select('*')
      .eq('username', username)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async getProfileById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_profiles')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async createProfile(profile: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_profiles')
      .insert(profile)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async updateProfile(id: string, profile: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_profiles')
      .update(profile)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async deleteProfile(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('insta_profiles')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
