import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';
import { AwsSqsService } from '../../../aws/aws.sqs.service';

@Injectable()
export class AiJobsService {
  constructor(
    private readonly db: SupabaseService,
    private readonly awsService: AwsSqsService,
  ) {}

  /**
   * @description This function gets all AI jobs.
   * @param offset {number}
   * @param limit {number}
   * @param search {string}
   * @returns {Promise<{ data: AiJobs; total: number }>}
   */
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

  /**
   * @description This function gets an AI job by ID.
   * @param id {string}
   * @returns {Promise<AiJob | null>}
   */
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

  /**
   * @description This function creates a new AI job.
   * @param job {AiJobPost}
   * @returns {AiJob | null}
   */
  async postAiJob(job: AiJobPost): Promise<AiJob | null> {
    let jobId = '';
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('ai_jobs')
        .insert({
          ...job,
          state: 'STARTING',
          current_extracted_videos: 0,
          analyzed_videos: 0,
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
      throw new Error(`Failed to process job: ${error.message}`);
    }
  }

  /**
   * @description This function updates an AI job.
   * @param job {AiJob}
   * @returns {AiJob}
   */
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

  /**
   * @description This function patches an AI job.
   * @param id {string}
   * @param job {Partial<AiJob>}
   * @returns {AiJob}
   */
  async patchAiJob(id: string, job: Partial<AiJob>): Promise<AiJob> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .update(job)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Job with ID ${id} not found`);
    return data;
  }

  /**
   * @description This function deletes an AI job.
   * @param id {string}
   * @returns {void}
   */
  async deleteAiJob(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_jobs').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  /**
   * @description This function gets the watched videos stats by shortcode.
   * @param shortcode {string}
   * @returns {Promise<{ published_at: Date; watched_videos: number; extracted: number; }>}
   */
  async getWatchedVideosStatsByShortcode(shortcode: string): Promise<{
    published_at: Date;
    watched_videos: number;
    extracted: number;
  }> {
    try {
      const supabase = this.db.getClient();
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
      const isoPublishDate = new Date(shortcodeData.publish_date).toISOString();
      const { count: totalCount, error: countError } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', isoPublishDate);
      if (countError) {
        throw new HttpException(
          `Error counting watched videos: ${countError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const { count: extractedCount, error: extractedError } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', isoPublishDate)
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
        extracted: extractedCount ?? 0,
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

  /**
   * @description This function gets the monitored videos by usernames.
   * @param offset {number}
   * @param limit {number}
   * @param search {string}
   * @returns {Promise<{ data: { username: string; video_codes: { code: string; is_extracted: boolean; }[]; }[]; total: number }>}
   */
  async getMonitoredVideosByUsernames(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{
    data: {
      username: string;
      video_codes: { code: string; is_extracted: boolean }[];
    }[];
    total: number;
  }> {
    const supabase = this.db.getClient();
    let query = supabase
      .from('insta_content')
      .select('id, username, code, is_extracted')
      .eq('is_monitored', true);
    if (search) {
      query = query.ilike('username', `%${search}%`);
    }
    query = query.range(offset, offset + limit - 1);
    const { data: videosData, error: videosError } = await query;
    if (videosError) {
      throw new HttpException(
        videosError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const groupedVideos = Object.values(
      videosData.reduce(
        (acc, { id, username, code, is_extracted }) => {
          if (!acc[username]) {
            acc[username] = { id, username, video_codes: [] };
          }
          acc[username].video_codes.push({
            code,
            is_extracted,
          });
          return acc;
        },
        {} as Record<
          string,
          {
            id: string;
            username: string;
            video_codes: {
              code: string;
              is_extracted: boolean;
            }[];
          }
        >,
      ),
    );
    const { data: count, error: countError } = await supabase.rpc(
      'count_distinct_usernames_monitored',
    );
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return {
      data: groupedVideos,
      total: count,
    };
  }
}
