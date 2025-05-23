import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiError, AiErrorPost, AiErrors } from './ai-errors.interface';

@Injectable()
export class AiErrorsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiErrors(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiErrors; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_errors')
      .select('*', { count: 'estimated' })
      .order('created_at', { ascending: false });
    if (search) {
      query = query.ilike(
        'id, job_id, job_run_id, watched_video, error_message',
        `%${search}%`,
      );
    }
    const { count, error: countError } = await query;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    if (offset >= count) {
      return { data: [], total: count };
    }
    query = query.range(offset, Math.min(offset + limit - 1, count - 1));
    const { data, error } = await query;
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    return { data, total: count ?? 0 };
  }

  async getAiError(id: string): Promise<AiError | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_errors')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Error with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiError(job: AiErrorPost): Promise<AiError | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_errors')
      .insert(job)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async putAiError(job: AiError): Promise<AiError> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_errors')
      .update(job)
      .eq('id', job.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Error with ID ${job.id} not found`);
    return data;
  }

  async deleteAiError(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_errors').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}
