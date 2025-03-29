import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiResult, AiResultPost, AiResults } from './ai-results.interface';

@Injectable()
export class AiResultsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiResults(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    const { data, error } = await this.db.getClient().rpc(
      'search_ai_results',
      {
        p_offset: offset,
        p_limit: limit,
        p_search: search || '',
      },
      { count: 'exact' },
    );

    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    let total = 0;
    if (data && data.length > 0) {
      total = Number(data[0].total_count) || 0;
    }

    // Suponiendo que count se retorna correctamente
    return { data, total };
  }

  async getAiMatches(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    const { data, error } = await this.db.getClient().rpc(
      'search_ai_matches',
      {
        p_offset: offset,
        p_limit: limit,
        p_search: search || '',
      },
      { count: 'exact' },
    );

    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    let total = 0;
    if (data && data.length > 0) {
      total = Number(data[0].total_count) || 0;
    }
    return { data, total };
  }

  async getAiResult(id: string): Promise<AiResult | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Result with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiResult(job: AiResultPost): Promise<AiResult | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .insert(job)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async putAiResult(job: AiResult): Promise<AiResult> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .update(job)
      .eq('id', job.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (!data)
      throw new NotFoundException(`Result with ID ${job.id} not found`);
    return data;
  }

  async deleteAiResult(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_results').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}
