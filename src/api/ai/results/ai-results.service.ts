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
    let query = this.db
      .getClient()
      .from('ai_results')
      .select(
        `
        *,
        monitoredContent:insta_content!ai_results_monitored_video_fkey (
          image_url,
          code,
          caption,
          username,
          coauthor_producers,
          monitored_by
        ),
        watchedContent:insta_content!ai_results_watched_video_fkey (
          image_url,
          code,
          caption,
          username,
          coauthor_producers,
          monitored_by
        )
        `,
        { count: 'exact' },
      )
      .order('created_at', { ascending: false });

    if (search) {
      const filter = [
        `monitoredContent.code.ilike.%${search}%`,
        `monitoredContent.caption.ilike.%${search}%`,
        `monitoredContent.username.ilike.%${search}%`,
        `monitoredContent.monitored_by.ilike.%${search}%`,
        `watchedContent.code.ilike.%${search}%`,
        `watchedContent.caption.ilike.%${search}%`,
        `watchedContent.username.ilike.%${search}%`,
        `watchedContent.monitored_by.ilike.%${search}%`,
      ].join(',');
      query = query.or(filter);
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

  async getAiMatches(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_results')
      .select(
        `
        *,
        monitoredContent:insta_content!ai_results_monitored_video_fkey (
          image_url,
          code,
          caption,
          username,
          coauthor_producers,
          monitored_by
        ),
        watchedContent:insta_content!ai_results_watched_video_fkey (
          image_url,
          code,
          caption,
          username,
          coauthor_producers,
          monitored_by
        )
        `,
        { count: 'exact' },
      )
      .gte('max_similarity', 0.75)
      .order('created_at', { ascending: false });

    if (search) {
      const filter = [
        `monitoredContent.code.ilike.%${search}%`,
        `monitoredContent.caption.ilike.%${search}%`,
        `monitoredContent.username.ilike.%${search}%`,
        `monitoredContent.monitored_by.ilike.%${search}%`,
        `watchedContent.code.ilike.%${search}%`,
        `watchedContent.caption.ilike.%${search}%`,
        `watchedContent.username.ilike.%${search}%`,
        `watchedContent.monitored_by.ilike.%${search}%`,
      ].join(',');
      query = query.or(filter);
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
