import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';
import { AwsService } from '../../../aws/aws.service';

@Injectable()
export class AiJobsService {
  constructor(
    private readonly db: SupabaseService,
    private readonly awsService: AwsService,
  ) {}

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
        .insert({
          ...job,
          state: 'PENDING',
          current_fetched_videos: 0,
          current_extracted_videos: 0,
          analyzed_videos: 0
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      jobId = data.id;

      const messageBody = {
        monitored_shortcode: job.monitored_video,
        watched_shortcodes: job.watched_videos,
        platform: 'instagram',
        extension: 'jpg',
      };

      await this.awsService.sendMessage(messageBody);
      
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
        `Failed to process job: ${error.message}`,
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

  async getWatchedVideosStatsByShortcode(shortcode: string): Promise<{
    published_at: Date;
    watched_videos: number;
    fetched: number;
    extracted: number;
  }> {
    try {
      const supabase = this.db.getClient();
      
      // First get the creation date of the monitored shortcode
      const { data: shortcodeData, error: shortcodeError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('is_monitored', true)
        .eq('code', shortcode)
        .single();

      if (shortcodeError) {
        throw new HttpException(
          `Error fetching shortcode creation date: ${shortcodeError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (!shortcodeData) {
        throw new NotFoundException(`Shortcode ${shortcode} not found`);
      }

      // Get total count of watched videos after the shortcode creation date
      const { count: totalCount, error: countError } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', shortcodeData.publish_date);

      if (countError) {
        throw new HttpException(
          `Error counting watched videos: ${countError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      // Get count of fetched videos
      const { count: fetchedCount, error: fetchedError } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', shortcodeData.publish_date)
        .eq('is_fetched', true);

      if (fetchedError) {
        throw new HttpException(
          `Error counting fetched videos: ${fetchedError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      // Get count of extracted videos
      const { count: extractedCount, error: extractedError } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', shortcodeData.publish_date)
        .eq('is_extracted', true);

      if (extractedError) {
        throw new HttpException(
          `Error counting extracted videos: ${extractedError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return {
        published_at: shortcodeData.publish_date,
        watched_videos: totalCount ?? 0,
        fetched: fetchedCount ?? 0,
        extracted: extractedCount ?? 0
      };
    } catch (error) {
      console.error(error);
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get watched content statistics: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
