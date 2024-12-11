import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class WatchedContentService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getAllWatchedContent(): Promise<any[]> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.from('watched_content').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async createWatchedContent(content: any): Promise<any> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('watched_content')
      .insert(content)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }
}
