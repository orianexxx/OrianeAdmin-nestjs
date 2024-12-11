import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedContentService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async getAllProtectedContent(): Promise<any[]> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .select('*');

    if (error) throw new Error(error.message);
    return data;
  }

  async createProtectedContent(content: any): Promise<any> {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .insert(content)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }
}
