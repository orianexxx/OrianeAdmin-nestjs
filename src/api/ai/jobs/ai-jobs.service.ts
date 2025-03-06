import { Injectable, NotFoundException, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';

@Injectable()
export class AiJobsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiJobs(offset: number, limit: number, search?: string): Promise<{ data: AiJobs; total: number }> {
    let query = this.db.getClient().from('ai_jobs').select('*', { count: 'estimated' }).order('created_at', { ascending: false });

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { count, error: countError } = await query;

    if (countError) {
      throw new HttpException(countError.message, HttpStatus.INTERNAL_SERVER_ERROR);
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

  async getAiJob(id: string): Promise<AiJob | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('ai_jobs').select('*').eq('id', id).single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Job with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiJob(job: AiJobPost): Promise<AiJob | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('ai_jobs').insert(job).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async putAiJob(job: AiJob): Promise<AiJob> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase.from('ai_jobs').update(job).eq('id', job.id).select().single();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Job with ID ${job.id} not found`);
    return data;
  }

  async deleteAiJob(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_jobs').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}