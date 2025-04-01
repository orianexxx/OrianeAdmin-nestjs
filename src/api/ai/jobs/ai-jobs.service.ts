import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiJob, AiJobPost, AiJobs } from './ai-jobs.interface';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AiJobsService {
  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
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
   * @description This function creates a new AI job. If a job already exists, it will throw an error.
   * @param job {AiJobPost}
   * @returns {AiJob | null}
   */
  async postAiJob(job: AiJobPost): Promise<AiJob | null> {
    let jobId = '';
    try {
      const supabase = this.db.getClient();
      const { data: existingJob, error: checkError } = await supabase
        .from('ai_jobs')
        .select('id')
        .eq('monitored_video', job.monitored_video)
        .eq('model', job.model)
        .single();
      if (checkError && checkError.code !== 'PGRST116') {
        throw new Error(checkError.message);
      }
      if (existingJob) {
        throw new HttpException(
          `Duplicate job: A job already exists for video ${job.monitored_video} with model ${job.model}`,
          HttpStatus.CONFLICT,
        );
      }
      const { data, error } = await supabase
        .from('ai_jobs')
        .insert(job)
        .select()
        .single();
      if (error) throw new Error(error.message);
      jobId = data.id;
      const messageBody = {
        monitored_video: job.monitored_video,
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
      if (jobId) {
        const supabase = this.db.getClient();
        const res = await supabase
          .from('ai_jobs')
          .update({ state: 'FAILED' })
          .eq('id', jobId);
        if (res.error) {
          console.error('Error updating FAILED job state:', res.error.message);
        }
      }
      if (error instanceof HttpException) {
        throw error;
      }
      throw new Error(`Failed to process job: ${error.message}`);
    }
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
   * @description This function gets an AI job by code.
   * @param code {string}
   * @returns {Promise<AiJob | null>}
   */
  async getAiJobByCode(code: string): Promise<AiJob | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('*')
      .eq('monitored_video', code)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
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
      const [totalRes, extractedRes] = await Promise.all([
        supabase
          .from('insta_content')
          .select('*', { count: 'exact' })
          .eq('is_watched', true)
          .gte('publish_date', isoPublishDate),
        supabase
          .from('insta_content')
          .select('*', { count: 'exact', head: true })
          .eq('is_watched', true)
          .gte('publish_date', isoPublishDate)
          .eq('is_extracted', true),
      ]);
      if (totalRes.error) {
        throw new HttpException(
          `Error counting watched videos: ${totalRes.error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (extractedRes.error) {
        throw new HttpException(
          `Error counting extracted videos: ${extractedRes.error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return {
        published_at: shortcodeData.publish_date,
        watched_videos: totalRes.count ?? 0,
        extracted: extractedRes.count ?? 0,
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

  /**
   * @description This function gets the published date for an AI job.
   * @param id {string}
   * @returns {Promise<Date>}
   */
  async getPublishedDate(id: string): Promise<Date> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('published_date')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data.published_date;
  }

  /**
   * Gets the analysis progress for a specific AI job
   * @param jobId The ID of the AI job to check progress for
   * @returns Progress information including total content items, analyzed items, and percentage
   */
  async getJobAnalysisProgress(jobId: string): Promise<{
    total: number;
    analyzed: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();
      await supabase.rpc('execute_sql', {
        query: "SET statement_timeout = '60000'",
      });
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video')
        .eq('id', jobId)
        .single();
      if (jobError) {
        throw new HttpException(
          `Error fetching job data: ${jobError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', jobData.monitored_video)
        .single();
      if (videoError) {
        throw new HttpException(
          `Error fetching video data: ${videoError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const [totalResult, analyzedResult] = await Promise.all([
        supabase
          .from('insta_content')
          .select('id', { count: 'exact' })
          .gte('publish_date', videoData.publish_date),
        supabase
          .from('ai_results')
          .select('id', { count: 'exact' })
          .eq('job_id', jobId),
      ]);
      if (totalResult.error) {
        throw new HttpException(
          `Error counting total content: ${totalResult.error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (analyzedResult.error) {
        throw new HttpException(
          `Error counting analyzed results: ${analyzedResult.error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const total = totalResult.count || 0;
      const analyzed = analyzedResult.count || 0;
      const progress =
        total > 0 ? Math.round((analyzed / total) * 100 * 100) / 100 : 0;
      return { total, analyzed, progress };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Error getting job analysis progress: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * @description This function gets the state of an AI job.
   * @param jobId {string}
   * @returns {Promise<{ state: string }>}
   */
  async getJobState(jobId: string): Promise<{ state: string }> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('state')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Job with ID ${jobId} not found`);
    return { state: data.state };
  }

  /**
   * @description This function runs an AI job.
   * @param jobId {string}
   * @param batchSize {number}
   * @param debug {boolean}
   * @returns {Promise<{ total: number; dispatched: number }>}
   */
  async runJob(
    jobId: string,
    batchSize: number = 50,
    debug: boolean = false,
  ): Promise<{ total: number; dispatched: number }> {
    try {
      const supabase = this.db.getClient();
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, model, published_date')
        .eq('id', jobId)
        .single();
      if (debug) {
        console.log(`Job data: ${JSON.stringify(jobData)}`);
      }
      if (jobError) {
        throw new HttpException(
          `Error fetching job data: ${jobError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const queueUrl = this.configService.get<string>(
        'AWS_SQS_AI_FRAME_COMPARISON_URL',
      );
      if (!queueUrl) {
        throw new Error(
          'Missing AWS_SQS_AI_FRAME_COMPARISON_URL in environment',
        );
      }
      const { data: processedVideos, error: processedError } = await supabase
        .from('ai_results')
        .select('watched_video')
        .eq('monitored_video', jobData.monitored_video);
      if (debug) {
        console.log(`Processed videos count: ${processedVideos?.length || 0}`);
      }
      if (processedError) {
        throw new HttpException(
          `Error fetching processed videos: ${processedError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const processedCodes = new Set(
        processedVideos?.map((v) => v.watched_video) || [],
      );
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      const BATCH_SIZE = batchSize;
      const PAGE_SIZE = batchSize;
      let offset = 0;
      let hasMore = true;
      let batch: string[] = [];
      let totalVideos = 0;
      let dispatchedVideos = 0;
      while (hasMore) {
        const { data: watchedVideos, error: watchedError } = await supabase
          .from('insta_content')
          .select('code')
          .eq('is_watched', true)
          .gte('publish_date', jobData.published_date)
          .neq('code', jobData.monitored_video)
          .range(offset, offset + PAGE_SIZE - 1);
        if (debug) {
          console.log(
            `Fetching watched videos from offset ${offset} to ${
              offset + PAGE_SIZE - 1
            }`,
          );
        }
        if (watchedError) {
          throw new HttpException(
            `Error fetching watched videos: ${watchedError.message}`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        if (!watchedVideos || watchedVideos.length === 0) {
          hasMore = false;
          break;
        }
        let sentFirstMessage = false;
        for (const video of watchedVideos) {
          if (!processedCodes.has(video.code)) {
            batch.push(video.code);
            totalVideos += 1;
            if (batch.length === BATCH_SIZE) {
              const messageBody = {
                job_id: jobId,
                monitored_shortcode: jobData.monitored_video,
                watched_shortcodes: batch,
                platform: 'instagram',
                extension: 'jpg',
              };
              if (debug) {
                console.log(
                  `Sending message for batch starting at offset ${offset}: ${JSON.stringify(
                    messageBody,
                  )}`,
                );
              }
              try {
                await awsService.sendMessage(messageBody);
                dispatchedVideos += batch.length;
                if (!sentFirstMessage) {
                  await supabase
                    .from('ai_jobs')
                    .update({ state: 'RUNNING' })
                    .eq('id', jobId);
                  sentFirstMessage = true;
                }
              } catch (err) {
                console.error(
                  `Failed to send message for batch starting at offset ${offset}: ${err.message}`,
                );
              }
              batch = [];
            }
          } else if (debug) {
            console.log(`Skipping processed video ${video.code}`);
          }
        }
        offset += PAGE_SIZE;
        if (watchedVideos.length < PAGE_SIZE) {
          hasMore = false;
        }
      }
      if (batch.length > 0) {
        const messageBody = {
          job_id: jobId,
          monitored_shortcode: jobData.monitored_video,
          watched_shortcodes: batch,
          platform: 'instagram',
          extension: 'jpg',
        };
        try {
          await awsService.sendMessage(messageBody);
          dispatchedVideos += batch.length;
        } catch (err) {
          console.error(`Failed to send final batch message: ${err.message}`);
        }
      }
      return {
        total: totalVideos,
        dispatched: dispatchedVideos,
      };
    } catch (error) {
      const supabase = this.db.getClient();
      await supabase
        .from('ai_jobs')
        .update({ state: 'FAILED' })
        .eq('id', jobId);

      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Error running job: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
