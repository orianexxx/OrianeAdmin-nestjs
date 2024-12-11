import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class MatchedContentService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getMatches(): Promise<any[]> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase.from('matched_content').select('*');

    if (error) throw new Error(error.message);
    return data;
  }
}
