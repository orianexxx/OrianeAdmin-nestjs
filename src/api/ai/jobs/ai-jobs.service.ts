import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../../../database/supabase.service';
import type {
  AiJob,
  AiJobPost,
  AiJobRun,
  AiJobRunPost,
  AiJobs,
} from './ai-jobs.interface';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { getSscdLambdaExpCost } from '../../../aws/utils';
import { MODELS } from '../../../models/models';

const AI_JOB_RUN_BATCH_SIZE = 1000;

@Injectable()
export class AiJobsService {
  private readonly logger = new Logger(AiJobsService.name);
  private readonly debug: boolean;

  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
    private readonly awsService: AwsSqsService,
  ) {
    this.debug = this.configService.get<boolean>('DEBUG') ?? false;
  }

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
   * description This function starts a new AI job: Post the job and runs the first Run.
   * @param monitoredVideo {string}
   * @param model {string}
   * @param useGpu {boolean}
   * @returns {Promise<AiJob>}
   */
  async startJob(
    monitoredVideo: string,
    model: string,
    useGpu: boolean = false,
  ): Promise<{
    aiJob: AiJob;
    aiJobRun: AiJobRun;
  }> {
    const postAiJobRes = await this.postAiJob(monitoredVideo, model, useGpu);
    if (
      (postAiJobRes as any)?.error ||
      postAiJobRes instanceof Error ||
      postAiJobRes instanceof HttpException
    ) {
      const errorMessage =
        (postAiJobRes as any)?.error?.message ??
        (postAiJobRes as unknown as Error).message;
      throw new HttpException(
        `Failed to start (POST) the new AI Job for ${monitoredVideo}: ${errorMessage}`,
        (postAiJobRes as any)?.status ?? HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const jobId = (postAiJobRes as AiJob)?.id || null;
    if (!jobId) {
      throw new HttpException(
        `Failed to start (POST) the new AI Job for ${monitoredVideo}: No ID returned`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const runJobRes = await this.runJob(jobId);
    return {
      aiJob: postAiJobRes as AiJob,
      aiJobRun: runJobRes as AiJobRun,
    };
  }

  /**
   * description This function runs a ai-job run.
   * @param jobId {string}
   * @returns {Promise<AiJob>}
   */
  async runJob(jobId: string): Promise<AiJobRun> {
    if (
      !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
        jobId,
      )
    ) {
      throw new Error(`Invalid UUID for jobId: ${jobId}`);
    }
    const supabase = this.db.getClient();
    const { data: aiJobData, error: aiJobError } = await supabase
      .from('ai_jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();
    if (aiJobError) throw new Error(aiJobError.message);
    if (!aiJobData)
      throw new NotFoundException(`Job with ID ${jobId} not found`);
    const lastAiJobRun = await this.getLastAiJobRun(jobId);
    let comparisonsToProcess = 0;
    if (lastAiJobRun) {
      comparisonsToProcess = lastAiJobRun.comparisons_to_process;
    } else {
      const watchedVideosStats =
        await this.getWatchedVideosStatsByPublishedDate(
          aiJobData.published_date,
        );
      if (watchedVideosStats?.watched_videos === 0) {
        throw new HttpException(
          `No newer watched videos found for job ${jobId}`,
          HttpStatus.NOT_MODIFIED,
        );
      }
      comparisonsToProcess = watchedVideosStats.watched_videos;
    }
    if (comparisonsToProcess === 0) {
      throw new HttpException(
        `No watched videos found for job ${jobId} after ${aiJobData.published_date.toISOString()}`,
        HttpStatus.NOT_MODIFIED,
      );
    }
    const aiJobRunPost: AiJobRunPost = {
      job_id: jobId,
      comparisons_to_process: comparisonsToProcess,
      comparisons_processed: 0,
      comparisons_failed: 0,
      warnings_count: 0,
      last_video_code: null,
      last_published_date: null,
      started_at: null,
      finished_at: null,
      state: 'STARTING',
      estimated_cost: getSscdLambdaExpCost(comparisonsToProcess),
    };
    const aiJobRun = await this.postAiJobRun(aiJobRunPost);
    if (!aiJobRun?.id) {
      throw new HttpException(
        `Failed to start (POST) the new AI Job Run for ${jobId}: No ID returned`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    // TODO: processRunJob in background
    const aiJobRunRes = await this.processRunJob(
      jobId,
      aiJobRun.id,
      aiJobData.model,
      aiJobData.monitored_video,
      aiJobData.published_date,
      comparisonsToProcess,
      AI_JOB_RUN_BATCH_SIZE,
    );
    if (!aiJobRunRes) {
      throw new HttpException(
        `Failed to process the AI Job Run with ID: ${aiJobRun.id}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const updatedAiJobRun = await this.updateAiJobRun({
      ...aiJobRun,
      comparisons_failed: aiJobRunRes.total - aiJobRunRes.dispatched,
      last_video_code: aiJobRunRes.lastPublishedCode,
      last_published_date: aiJobRunRes.lastPublishedDate,
      started_at: new Date(),
      state: 'RUNNING',
    });
    if (!updatedAiJobRun) {
      throw new HttpException(
        `After successfully processing the AI Job Run with ID: ${aiJobRun.id}, failed to update the AI Job Run`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return updatedAiJobRun;
  }

  /**
   * description This function processes a run job by getting all the videos shortcodes from the last published date
   * and then sending them to the SQS queue.
   * @param jobId {string}
   * @param publishedDate {Date}
   * @returns {Promise<void>}
   */
  async processRunJob(
    jobId: string,
    runId: string,
    model: string,
    monitoredVideo: string,
    lastPublishedDate: Date,
    watchedVideos: number,
    limit: number,
  ): Promise<{
    total: number;
    dispatched: number;
    lastPublishedDate: Date;
    lastPublishedCode: string;
  }> {
    let dispatched = 0;
    const safeLastPublishedDate =
      lastPublishedDate instanceof Date
        ? lastPublishedDate
        : new Date(lastPublishedDate);
    let newLastPublishedDate = safeLastPublishedDate;
    let newLastPublishedCode = '';
    const iterations = Math.ceil(watchedVideos / limit) + 1;
    const supabase = this.db.getClient();
    for (let i = 0; i < iterations; i++) {
      const { data, error } = await supabase
        .from('insta_content')
        .select('code, publish_date')
        .eq('is_watched', true)
        .gte('publish_date', safeLastPublishedDate.toISOString())
        .order('publish_date', { ascending: false })
        .range(i * limit, (i + 1) * limit - 1);
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) {
        if (i === 0) {
          throw new HttpException(
            `No newer watched videos found for job ${jobId} after ${safeLastPublishedDate.toISOString()}`,
            HttpStatus.NOT_MODIFIED,
          );
        }
        break;
      }
      const parsedData = data.map((item) => ({
        ...item,
        publish_date: new Date(item.publish_date),
      }));
      const message = this.buildMessage(
        jobId,
        runId,
        monitoredVideo,
        parsedData.map((item) => item.code),
        model,
      );
      if (message.watched_shortcodes.length === 0) {
        break;
      }
      await this.sendBatch(this.awsService, message);
      dispatched += message.watched_shortcodes.length || 0;
      const oldestPublishedDate: { publish_date: Date; code: string } =
        parsedData.sort(
          (a, b) => a.publish_date.getTime() - b.publish_date.getTime(),
        )[0];
      if (oldestPublishedDate.publish_date > newLastPublishedDate) {
        newLastPublishedDate = oldestPublishedDate.publish_date;
        newLastPublishedCode = oldestPublishedDate.code;
      }
    }
    return {
      total: watchedVideos,
      dispatched,
      lastPublishedDate: newLastPublishedDate,
      lastPublishedCode: newLastPublishedCode,
    };
  }

  /**
   * Private helper method to send a batch of messages to AWS SQS.
   * @param awsService The AWS SQS service instance.
   * @param msg The message to send.
   * @returns A promise that resolves when the message is sent.
   */
  private async sendBatch(awsService: AwsSqsService, msg: any): Promise<void> {
    try {
      await awsService.sendMessage(msg);
      if (this.debug) {
        this.logger.debug(
          `Sent message batch: ${msg.watched_shortcodes.length}`,
        );
      }
    } catch (e) {
      this.logger.error(`Failed to send batch: ${e.message}`);
    }
  }

  /**
   * Private helper method to build a message for a batch of watched videos.
   * @param jobId The job ID.
   * @param monitored The monitored shortcode.
   * @param batch The batch of watched videos.
   * @returns The message to send.
   */
  private buildMessage(
    jobId: string,
    runId: string,
    monitored: string,
    batch: string[],
    model: string,
  ) {
    return {
      job_id: jobId,
      job_run_id: runId,
      monitored_shortcode: monitored,
      watched_shortcodes: [...batch],
      model: model.toLowerCase(),
      frame_details: true,
      platform: 'instagram',
      extension: 'jpg',
    };
  }

  /**
   * description This function gets the last AI job run.
   * @param jobId {string}
   * @returns {Promise<AiJobRun>}
   */
  async getLastAiJobRun(jobId: string): Promise<AiJobRun | null> {
    const supabase = this.db.getClient();
    const { data } = await supabase
      .from('ai_jobs_runs')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .maybeSingle();
    return data ?? null;
  }

  /**
   * description Create a new AiJobRun.
   * @param aiJobRun {AiJobRunPost}
   * @returns {Promise<AiJobRun>}
   */
  async postAiJobRun(aiJobRun: AiJobRunPost): Promise<AiJobRun> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .insert(aiJobRun)
      .select('*')
      .single();
    if (error) {
      throw new Error(error.message ?? 'Unknown error during postAiJobRun');
    }
    return data;
  }

  /**
   * description This function updates an AI job run.
   * @param aiJobRun {AiJobRun}
   * @returns {Promise<AiJobRun>}
   */
  async updateAiJobRun(aiJobRun: AiJobRun): Promise<AiJobRun> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .update(aiJobRun)
      .eq('id', aiJobRun.id)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }

  /**
   * @description This function creates a new AI job. If a job already exists, it will throw an error.
   * @param monitoredVideo {string}
   * @param model {string}
   * @param useGpu {boolean}
   * @returns {AiJob | null}
   */
  async postAiJob(
    monitoredVideo: string,
    model: string,
    useGpu: boolean,
  ): Promise<AiJob | { error: Error; status: number }> {
    try {
      if (!MODELS?.includes(model.toUpperCase())) {
        throw new HttpException(
          `Invalid model: ${model}`,
          HttpStatus.BAD_REQUEST,
        );
      }
      const aiJobExists = await this.verifyAiJob(monitoredVideo, model, useGpu);
      if (aiJobExists) {
        throw new HttpException(
          `Duplicate job: A job already exists for video ${monitoredVideo} with model ${model} and use_gpu ${Boolean(useGpu)}`,
          HttpStatus.CONFLICT,
        );
      }
      const supabase = this.db.getClient();
      const { data: publishedDate, error: publishedDateError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', monitoredVideo)
        .maybeSingle();
      if (publishedDateError) {
        throw new HttpException(
          publishedDateError.message,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const postAiJob: AiJobPost = {
        monitored_video: monitoredVideo,
        published_date: publishedDate.publish_date,
        model: model,
        use_gpu: Boolean(useGpu),
        threshold: 0.5,
      };
      const { data, error } = await supabase
        .from('ai_jobs')
        .insert(postAiJob)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data;
    } catch (error) {
      return {
        error: error as Error,
        status:
          error instanceof HttpException
            ? error.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR,
      };
    }
  }

  /**
   * @description Verifies if an AI job exists by code, model and use_gpu.
   * @param monitoredVideo {string}
   * @param model {string}
   * @param useGpu {boolean}
   * @returns {Promise<boolean>}
   */
  async verifyAiJob(
    monitoredVideo: string,
    model: string,
    useGpu: boolean,
  ): Promise<boolean> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('*')
      .eq('monitored_video', monitoredVideo)
      .eq('model', model)
      .eq('use_gpu', useGpu)
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    return data ? true : false;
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
      .maybeSingle();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Job with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  /**
   * @description This function gets the AI jobs by code.
   * @param code {string}
   * @returns {Promise<AiJob | null>}
   */
  async getAiJobsByCode(code: string): Promise<AiJobs | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('*')
      .eq('monitored_video', code);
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
      .maybeSingle();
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
      .maybeSingle();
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
   * @description This function gets all runs for an AI job.
   * @param id {string}
   * @returns {Promise<AiJobRun[]>}
   */
  async getAiJobRuns(id: string): Promise<AiJobRun[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .select('*')
      .eq('job_id', id);
    if (error) throw new Error(error.message);
    return data;
  }

  /**
   * @description This function gets the AI job run by ID.
   * @param id {string}
   * @param runId {string}
   * @returns {Promise<AiJobRun | null>}
   */
  async getAiJobRunById(id: string, runId: string): Promise<AiJobRun | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .select('*')
      .eq('job_id', id)
      .eq('id', runId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }

  /**
   * @description This function gets the videos to compare stats by shortcode.
   * @param shortcode {string}
   * @returns {Promise<{ published_at: Date; total: number; downloaded: number; extracted: number; }>}
   */
  async getVideosToCompareStatsByShortcode(shortcode: string): Promise<{
    published_at: Date;
    total: number;
    downloaded: number;
    extracted: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const { data: shortcodeData, error: shortcodeError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('is_monitored', true)
        .eq('code', shortcode)
        .maybeSingle();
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
      const [totalRes, downloadedRes, extractedRes] = await Promise.all([
        supabase
          .from('insta_content')
          .select('*', { count: 'exact' })
          .eq('is_watched', true)
          .gte('publish_date', isoPublishDate),
        supabase
          .from('insta_content')
          .select('*', { count: 'exact', head: true })
          .eq('is_watched', true)
          .eq('is_downloaded', true)
          .gte('publish_date', isoPublishDate),
        supabase
          .from('insta_content')
          .select('*', { count: 'exact', head: true })
          .eq('is_watched', true)
          .eq('is_downloaded', true)
          .eq('is_extracted', true)
          .gte('publish_date', isoPublishDate),
      ]);
      if (totalRes.error) {
        throw new HttpException(
          `Error counting watched videos: ${totalRes.error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (downloadedRes.error) {
        throw new HttpException(
          `Error counting downloaded videos: ${downloadedRes.error.message}`,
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
        total: totalRes.count || 0,
        downloaded: downloadedRes.count || 0,
        extracted: extractedRes.count || 0,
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
   * @description This function gets the watched videos stats by published date.
   * @param publishedDate {Date}
   * @returns {Promise<{ published_at: Date; watched_videos: number; extracted: number; }>}
   */
  async getWatchedVideosStatsByPublishedDate(publishedDate: Date): Promise<{
    published_at: Date;
    watched_videos: number;
    extracted: number;
  }> {
    const supabase = this.db.getClient();
    const [totalRes, extractedRes] = await Promise.all([
      supabase
        .from('insta_content')
        .select('*', { count: 'exact' })
        .eq('is_watched', true)
        .gte('publish_date', publishedDate),
      supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gte('publish_date', publishedDate)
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
      published_at: publishedDate,
      watched_videos: totalRes.count || 0,
      extracted: extractedRes.count || 0,
    };
  }

  /**
   * @description This function gets the monitored videos by usernames.
   * @param offset {number}
   * @param limit {number}
   * @param search {string}
   * @returns {Promise<{ data: { username: string; video_codes: { code: string; is_extracted: boolean; }[]; }[]; total: number }>}
   */
  async getMonitoredVideosByUsernamesOrCodes(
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
      query = query.or(`username.ilike.%${search}%,code.ilike.%${search}%`);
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
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data.published_date;
  }

  /** Updates the threshold for an AI job
   * @param id {string}
   * @param threshold {number}
   * @returns {Promise<void>}
   */
  async updateThreshold(id: string, threshold: number): Promise<boolean> {
    try {
      const supabase = this.db.getClient();
      const { error } = await supabase
        .from('ai_jobs')
        .update({ threshold })
        .eq('id', id);
      if (error) {
        throw new HttpException(
          error.message,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to update threshold for job ${id}: ${error.message}`,
      );
      return false;
    }
  }

  /** Get threshold by JobId
   * @param id {string}
   * @returns {Promise<number>}
   */
  async getThreshold(id: string): Promise<number> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('threshold')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    return data.threshold;
  }

  /** Get all jobs thresholds
   * @returns {Promise<Record<string, number>>}
   */
  async getAllThresholds(): Promise<Record<string, number>> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('id, threshold')
      .not('threshold', 'is', null);
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    return data.reduce((acc, job) => {
      acc[job.id] = job.threshold;
      return acc;
    }, {});
  }

  /** Get estimated cost for an AI job
   * @param id {string}
   * @returns {Promise<number>}
   */
  async getJobEstimatedCost(id: string): Promise<number> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .select('estimated_cost')
      .eq('job_id', id);
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    if (!data) {
      throw new HttpException(
        `No estimated cost found for job ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return (
      data
        ?.map((run) => run.estimated_cost)
        .reduce((acc, curr) => acc + curr, 0) ?? 0
    );
  }

  /** Get estimated cost for an AI job run
   * @param id {string}
   * @returns {Promise<number>}
   */
  async getJobRunEstimatedCost(id: string): Promise<number> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs_runs')
      .select('estimated_cost')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    return data.estimated_cost;
  }

  /** Get estimated cost by number of comparisons
   * @param comparisons {number}
   * @returns {Promise<number>}
   */
  async getEstimatedCostByComparisons(comparisons: number): Promise<number> {
    return getSscdLambdaExpCost(comparisons);
  }

  /** Get new contents for an AI job
   * @param id {string}
   * @returns {Promise<{ total: number; downloaded: number; extracted: number }>}
   */
  async getNewContents(
    id: string,
  ): Promise<{ total: number; downloaded: number; extracted: number }> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('published_date')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    const { count: total, error: totalError } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .gte('publish_date', data.published_date);
    if (totalError) {
      throw new HttpException(
        totalError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const { count: downloaded, error: downloadedError } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_downloaded', true)
      .gte('publish_date', data.published_date);
    if (downloadedError) {
      throw new HttpException(
        downloadedError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const { count: extracted, error: extractedError } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_extracted', true)
      .gte('publish_date', data.published_date);
    if (extractedError) {
      throw new HttpException(
        extractedError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return {
      total,
      downloaded,
      extracted,
    };
  }

  /** Get monitored content username for an AI job
   * @param id {string}
   * @returns {Promise<string>}
   */
  async getMonitoredContentUsername(id: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('monitored_video')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    const { data: contentData, error: contentError } = await supabase
      .from('insta_content')
      .select('username')
      .eq('code', data.monitored_video)
      .maybeSingle();
    if (contentError) {
      throw new HttpException(
        contentError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return contentData.username;
  }
}
