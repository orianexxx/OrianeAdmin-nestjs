import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedContentService {
  constructor(private readonly db: SupabaseService) {}

  async getAllProtectedContent(
    searchTerm: string = '',
    offset: number = 0,
    limit: number = 10,
  ): Promise<{ contents: any[]; total: number }> {
    const supabase = this.db.getClient();

    const { data, error, count } = await supabase
      .from('protected_content')
      .select('*', { count: 'exact' })
      .ilike('user_id', `%${searchTerm}%`)
      .range(offset, offset + limit - 1);

    if (error) throw new Error(error.message);

    return { contents: data || [], total: count || 0 };
  }

  async getProtectedContentById(id: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async createProtectedContent(content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .insert(content)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async updateProtectedContent(id: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .update(content)
      .eq('id', id)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async deleteProtectedContent(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('protected_content')
      .delete()
      .eq('id', id);

    if (error) throw new Error(error.message);
  }
}
