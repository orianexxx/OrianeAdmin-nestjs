import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class WatchedContentService {
  constructor(private readonly db: SupabaseService) {}

  async getAllWatchedContent(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('watched_content').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async getWatchedContentById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_content')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async createWatchedContent(content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_content')
      .insert(content)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async updateWatchedContent(id: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('watched_content')
      .update(content)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async deleteWatchedContent(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('watched_content')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
