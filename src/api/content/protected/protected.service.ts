import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class ProtectedContentService {
  constructor(private readonly db: SupabaseService) {}

  async getAllProtectedContent(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .select('*');

    if (error) {
      throw new Error(`Error fetching all protected content: ${error.message}`);
    }

    return data;
  }

  async getAllProtectedContentById(
    userId: number,
    searchTerm: string = '',
    offset: number = 0,
    limit: number = 10,
  ): Promise<{ contents: any[]; total: number }> {
    const supabase = this.db.getClient();

    const { data, error, count } = await supabase
      .from('protected_content')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .ilike('caption', `%${searchTerm}%`)
      .range(offset, offset + limit - 1);

    if (error) {
      throw new Error(`Error fetching protected content: ${error.message}`);
    }

    return { contents: data || [], total: count || 0 };
  }

  async createProtectedContent(content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .insert(content)
      .single();

    if (error) {
      throw new Error(`Error creating protected content: ${error.message}`);
    }

    return data;
  }

  async updateProtectedContent(mediaId: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .update(content)
      .eq('media_id', mediaId)
      .single();

    if (error) {
      throw new Error(`Error updating protected content: ${error.message}`);
    }

    return data;
  }

  async updateProtectedContentById(id: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .update(content)
      .eq('id', id) // Usamos `id` en lugar de `media_id`
      .single();

    if (error) {
      throw new Error(`Error updating protected content: ${error.message}`);
    }

    return data;
  }

  async deleteProtectedContent(id: string): Promise<void> {
    const supabase = this.db.getClient();

    const { error } = await supabase
      .from('protected_content')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(`Error deleting protected content: ${error.message}`);
    }
  }
}
