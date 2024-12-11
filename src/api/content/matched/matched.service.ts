import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class MatchedContentService {
  constructor(private readonly db: SupabaseService) {}

  async getAllMatches(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('matched_content').select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async createMatch(matchData: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('matched_content')
      .insert(matchData)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }
}
