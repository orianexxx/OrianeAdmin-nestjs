import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type {
  AiWarning,
  AiWarningPost,
  AiWarnings,
} from './ai-warnings.interface';

@Injectable()
export class AiWarningsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiWarnings(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiWarnings; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_warnings')
      .select('*', { count: 'estimated' })
      .order('created_at', { ascending: false });
    if (search) {
      query = query.ilike(
        'id, job_id, job_run_id, watched_video, warning_message',
        `%${search}%`,
      );
    }
    const { count, error: countWarning } = await query;
    if (countWarning) {
      throw new HttpException(
        countWarning.message,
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

  async getAiWarning(id: string): Promise<AiWarning | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_warnings')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Warning with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiWarning(job: AiWarningPost): Promise<AiWarning | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_warnings')
      .insert(job)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async putAiWarning(job: AiWarning): Promise<AiWarning> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_warnings')
      .update(job)
      .eq('id', job.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (!data)
      throw new NotFoundException(`Warning with ID ${job.id} not found`);
    return data;
  }

  async deleteAiWarning(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_warnings').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}
