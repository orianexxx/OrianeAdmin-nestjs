import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import axios from 'axios';
import * as https from 'https';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';
import { AI_SERVER, AI_SERVER_USER, AI_SERVER_PASS } from 'src/main';

const agent = new https.Agent({
  rejectUnauthorized: false,
});

@Injectable()
export class AiJobsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiJobs(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiJobs; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_jobs')
      .select('*', { count: 'estimated' })
      .order('created_at', { ascending: false });
    if (search) {
      query = query.ilike('name', `%${search}%`);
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

  async getAiJob(id: string): Promise<AiJob | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Job with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiJob(job: AiJobPost): Promise<AiJob | null> {
    let jobId = '';
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('ai_jobs')
        .insert(job)
        .select()
        .single();
      if (error) throw new Error(error.message);
      jobId = data.id;
      const url = `${AI_SERVER}/instagram/jobs/async?job_id=${jobId}`;
      const monitoredVideos: string[] = Array.isArray(job.monitored_videos)
        ? job.monitored_videos
        : [];
      const watchedVideos: string[] = Array.isArray(job.watched_videos)
        ? job.watched_videos
        : [];
      const filteredShortcode1List = monitoredVideos.filter(
        (item) => typeof item === 'string' && item !== null,
      );
      const filteredShortcode2List = watchedVideos.filter(
        (item) => typeof item === 'string' && item !== null,
      );
      const params: {
        model: string;
        variant: string;
        frames_splitting?: { split_frames: number };
        frames_window?: { start_frame: number; end_frame: number };
      } = {
        model: job.model,
        variant: job.variant,
      };
      if (job.variant === 'frames_splitting') {
        params.frames_splitting = {
          split_frames: Number(job.params?.splitFrames) || 8,
        };
      }
      if (job.variant === 'frames_window') {
        params.frames_window = {
          start_frame: Number(job.params?.startFrame) || 0,
          end_frame: Number(job.params?.endFrame) || 32,
        };
      }
      const payload = {
        shortcode1_list: filteredShortcode1List,
        shortcode2_list: filteredShortcode2List,
        params,
        metadata: false,
      };
      axios.post(url, payload, {
        auth: {
          username: AI_SERVER_USER,
          password: AI_SERVER_PASS,
        },
        httpsAgent: AI_SERVER.startsWith('https') ? agent : undefined,
      });
      return data;
    } catch (error) {
      console.error(
        'Error during job creation:',
        error.response?.data || error.message,
      );
      const supabase = this.db.getClient();
      const res = await supabase
        .from('ai_jobs')
        .update({ state: 'FAILED' })
        .eq('id', jobId);
      if (res.error) {
        console.error('Error updating FAILED job state:', res.error.message);
      }
      throw new Error(
        `AI Server Error: ${error.response?.status} ${error.response?.statusText}`,
      );
    }
  }

  async putAiJob(job: AiJob): Promise<AiJob> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .update(job)
      .eq('id', job.id)
      .select()
      .single();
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
