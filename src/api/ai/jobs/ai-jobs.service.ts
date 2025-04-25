import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type {
  AiJob,
  AiJobPost,
  AiJobRun,
  AiJobRunPost,
  AiJobs,
} from './ai-jobs.interface';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { ConfigService } from '@nestjs/config';
import { MODELS } from '../../../models/models';
// deprecated
import { AiJobsAnalysisStateCron } from '../../../tasks/ai-jobs/analysis.cron';

const AI_JOB_RUN_BATCH_SIZE = 1000;

@Injectable()
export class AiJobsService {
  private readonly logger = new Logger(AiJobsService.name);
  private readonly debug: boolean;

  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
    private readonly awsService: AwsSqsService,
    private readonly analysisStateCron: AiJobsAnalysisStateCron,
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
   * description: This function starts a new AI job: Post the job and runs the first Run.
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
      postAiJobRes instanceof Error ||
      postAiJobRes instanceof HttpException
    ) {
      throw new HttpException(
        `Failed to start (POST) the new AI Job for ${monitoredVideo}: ${postAiJobRes.message}`,
        postAiJobRes instanceof HttpException
          ? postAiJobRes.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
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
   * description: This function runs a ai-job run.
   * @param jobId {string}
   * @returns {Promise<AiJob>}
   */
  async runJob(jobId: string): Promise<AiJobRun> {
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
      started_at: null,
      last_video_code: null,
      last_published_date: null,
      finished_at: null,
      state: 'STARTING',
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
      comparisons_processed: aiJobRunRes.dispatched,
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
   * description: This function processes a run job by getting all the videos shortcodes from the last published date
   * and then sending them to the SQS queue.
   * @param jobId {string}
   * @param publishedDate {Date}
   * @returns {Promise<void>}
   */
  async processRunJob(
    jobId: string,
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
    let newLastPublishedDate = lastPublishedDate;
    let newLastPublishedCode = '';
    const iterations = Math.ceil(watchedVideos / limit) + 1;
    const supabase = this.db.getClient();
    for (let i = 0; i < iterations; i++) {
      const { data, error } = await supabase
        .from('insta_content')
        .select('code, publish_date')
        .eq('is_watched', true)
        .gte('publish_date', lastPublishedDate)
        .order('publish_date', { ascending: false })
        .range(i * limit, (i + 1) * limit - 1);
      if (error) throw new Error(error.message);
      if (data || data.length === 0) {
        if (i === 0) {
          throw new HttpException(
            `No newer watched videos found for job ${jobId} after ${lastPublishedDate.toISOString()}`,
            HttpStatus.NOT_MODIFIED,
          );
        }
        break;
      }
      const message = this.buildMessage(
        jobId,
        monitoredVideo,
        data.map((item) => item.code),
        model,
      );
      if (message.watched_shortcodes.length === 0) {
        break;
      }
      await this.sendBatch(this.awsService, message);
      dispatched += message.watched_shortcodes.length || 0;
      const oldestPublishedDate: { publish_date: Date; code: string } =
        data.sort(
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
    monitored: string,
    batch: string[],
    model: string,
  ) {
    return {
      job_id: jobId,
      monitored_shortcode: monitored,
      watched_shortcodes: [...batch],
      model: model.toLowerCase(),
      frame_details: true,
      platform: 'instagram',
      extension: 'jpg',
    };
  }

  /**
   * description: This function gets the last AI job run.
   * @param jobId {string}
   * @returns {Promise<AiJobRun>}
   */
  async getLastAiJobRun(jobId: string): Promise<AiJobRun> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_job_runs')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data)
      throw new NotFoundException(`Last AI job run for job ${jobId} not found`);
    return data;
  }

  /**
   * description Create a new AiJobRun.
   * @param aiJobRun {AiJobRunPost}
   * @returns {Promise<AiJobRun>}
   */
  async postAiJobRun(aiJobRun: AiJobRunPost): Promise<AiJobRun> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_job_runs')
      .insert(aiJobRun)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }

  /**
   * description: This function updates an AI job run.
   * @param aiJobRun {AiJobRun}
   * @returns {Promise<AiJobRun>}
   */
  async updateAiJobRun(aiJobRun: AiJobRun): Promise<AiJobRun> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_job_runs')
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
        .select()
        .maybeSingle();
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
        watched_videos: totalRes.count || 0,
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

  /******************************/
  /**** DEPRECATED FUNCTIONS ****/
  /******************************/

  /**
   * Gets the analysis progress for a specific AI job.
   * @param jobId {string}
   * @returns {Promise<{ total: number; analyzed: number; progress: number }>}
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
        .maybeSingle();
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
        .maybeSingle();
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
   * Gets the analysis progress for a specific AI job (Optimal version).
   * @param jobId {string}
   * @returns {Promise<{ total: number; analyzed: number; progress: number }>}
   */
  async getJobAnalysisProgressOptimal(jobId: string): Promise<{
    total: number;
    analyzed: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, published_date')
        .eq('id', jobId)
        .maybeSingle();
      if (jobError) {
        throw new HttpException(
          `Error fetching job data: ${jobError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const monitoredVideo = jobData?.monitored_video;
      if (!monitoredVideo) {
        throw new NotFoundException(
          `Job ${jobId} has no monitored_video assigned`,
        );
      }
      const isoPublishDate = new Date(jobData.published_date).toISOString();
      const { data: totalData, error: totalError } = await supabase.rpc(
        'get_total_content_count',
        {
          p_date: isoPublishDate,
        },
      );
      if (totalError) {
        throw new HttpException(
          `Error counting total content: ${totalError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const total = totalData && totalData[0] ? totalData[0].total : 0;
      const { data: analyzedData, error: analyzedError } = await supabase.rpc(
        'get_analyzed_count',
        {
          p_job_id: jobId,
        },
      );
      if (analyzedError) {
        throw new HttpException(
          `Error counting analyzed results: ${analyzedError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const analyzed =
        analyzedData && analyzedData[0] ? analyzedData[0].analyzed : 0;
      const progress =
        total > 0 ? Math.round((analyzed / total) * 10000) / 100 : 0;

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
   * @description This function gets the sum of processed videos for an AI job.
   * @param jobId {string}
   * @returns {Promise<{ total: number }>}
   */
  async getJobProcessedVideosSum(jobId: string): Promise<{
    total: number;
  }> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('start_videos, end_videos, start_dates, end_dates')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Job with ID ${jobId} not found`);
    const sum = data.start_videos.reduce(
      (acc: number, curr: number) => acc + curr,
      0,
    );
    return {
      total: sum,
    };
  }

  /**
   * @description This function gets the state of an AI job from the analysis cron memory.
   * @param jobId {string}
   * @returns {Promise<{ state: string; inMemoryProgress?: { processed: number; total: number; repeats: number } }>}
   */
  async getJobState(jobId: string): Promise<{
    state: string;
    inMemoryProgress?: { processed: number; total: number; repeats: number };
  }> {
    // First check if the job exists
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_jobs')
      .select('state')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundException(`Job with ID ${jobId} not found`);
    // Get the in-memory progress from the cron
    const inMemoryProgress =
      this.analysisStateCron.getJobProgressFromMemory(jobId);
    return {
      state: data.state,
      inMemoryProgress: inMemoryProgress || undefined,
    };
  }

  /**
   * @description This function gets the progress history for an AI job.
   * @param jobId {string}
   * @returns {Promise<{ total: number; analyzed: number; progress: number }>}
   */
  async getJobProgressHistory(
    jobId: string,
  ): Promise<{ total: number; analyzed: number; progress: number }> {
    const supabase = this.db.getClient();
    // First check if the job exists
    const { data: job, error } = await supabase
      .from('ai_jobs')
      .select('id, published_date')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!job) throw new NotFoundException(`Job with ID ${jobId} not found`);
    let progressHistory = this.analysisStateCron.getJobProgressHistory(jobId);
    // If no history, fetch from DB and set it
    if (!progressHistory || !progressHistory.length) {
      const [totalResult, analyzedResult] = await Promise.all([
        supabase.rpc('get_total_content_count', {
          p_date: job.published_date,
        }),
        supabase.rpc('get_analyzed_count', {
          p_job_id: jobId,
        }),
      ]);
      if (totalResult.error)
        throw new Error(
          `Error getting total count: ${totalResult.error.message}`,
        );
      if (analyzedResult.error)
        throw new Error(
          `Error getting analyzed count: ${analyzedResult.error.message}`,
        );
      const total = totalResult.data?.[0]?.total || 0;
      const analyzed = analyzedResult.data?.[0]?.analyzed || 0;
      // Set into memory
      this.analysisStateCron.setJobProgressHistory(jobId, [
        { total, processed: analyzed },
      ]);
      progressHistory = [
        {
          total,
          processed: analyzed,
          repeats: 0,
          changedRepeats: 0,
        },
      ];
    }
    return {
      total: progressHistory[0].total,
      analyzed: progressHistory[0].processed,
      progress:
        progressHistory[0].total > 0
          ? Math.round(
              (progressHistory[0].processed / progressHistory[0].total) * 10000,
            ) / 100
          : 0,
    };
  }

  /**
   * @description This function runs an AI job by sending messages to AWS SQS in parallel.
   * @param jobId {string}
   * @param batchSize {number}
   * @param isRerun {boolean}
   * @returns {Promise<{ total: number; dispatched: number }>}
   */
  async runJobInParallel(
    jobId: string,
    batchSize: number = 10,
    isRerun: boolean = false,
  ): Promise<{ total: number; dispatched: number }> {
    try {
      const supabase = this.db.getClient();
      /* 1. Fetch job data */
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, model, published_date, start_videos')
        .eq('id', jobId)
        .maybeSingle();
      if (jobError) {
        throw new HttpException(
          `Error fetching job data: ${jobError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      /* 2. Set job state to STARTING */
      await supabase
        .from('ai_jobs')
        .update({ state: 'STARTING' })
        .eq('id', jobId);
      /* 3. Get the last processed date from results if this is a rerun */
      let lastProcessedDate = null;
      if (isRerun) {
        const { data: lastResult } = await supabase
          .from('ai_results')
          .select('created_at')
          .eq('job_id', jobId)
          .order('created_at', { ascending: false })
          .limit(1);
        if (lastResult && lastResult.length > 0) {
          lastProcessedDate = lastResult[0].created_at;
          if (this.debug) {
            this.logger.debug(`Last processed date: ${lastProcessedDate}`);
          }
        }
      }
      /* 4. Get video's publish date */
      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', jobData.monitored_video)
        .maybeSingle();
      if (videoError) {
        throw new HttpException(
          `Error fetching video data: ${videoError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      /* 5. Prepare AWS service */
      const queueUrl = this.configService.get<string>('AWS_SSCD_MODEL_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SSCD_MODEL_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      /* 6. Get already processed videos to avoid duplicates */
      const { data: processedVideos } = await supabase
        .from('ai_results')
        .select('watched_video')
        .eq('monitored_video', jobData.monitored_video);
      const processedCodes = new Set(
        processedVideos?.map((v) => v.watched_video) || [],
      );
      /* 7. Count and fetch new videos to process */
      let baseQuery = supabase
        .from('insta_content')
        .select('code', { count: 'exact' })
        .eq('is_watched', true)
        .gte('publish_date', videoData.publish_date)
        .neq('code', jobData.monitored_video);
      if (isRerun && lastProcessedDate) {
        baseQuery = baseQuery.gt('created_at', lastProcessedDate);
      }
      const { count: totalCount, error: baseError } = await baseQuery;
      if (baseError) {
        throw new HttpException(
          `Error counting new videos: ${baseError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      let newVideosCount = totalCount;
      // Exclude already processed videos
      if (processedCodes.size > 0) {
        const processedArray = Array.from(processedCodes);
        if (processedArray.length <= 100) {
          // For a small set of processed codes, we can use the "not in" filter directly.
          let countQuery = supabase
            .from('insta_content')
            .select('code', { count: 'exact' })
            .eq('is_watched', true)
            .gte('publish_date', videoData.publish_date)
            .neq('code', jobData.monitored_video)
            .not('code', 'in', `(${processedArray.join(',')})`);
          if (isRerun && lastProcessedDate) {
            countQuery = countQuery.gt('created_at', lastProcessedDate);
          }
          const { count: deltaCount, error: deltaCountError } =
            await countQuery;
          if (deltaCountError) {
            throw new HttpException(
              `Error counting new videos: ${deltaCountError.message}`,
              HttpStatus.INTERNAL_SERVER_ERROR,
            );
          }
          newVideosCount = deltaCount;
        } else {
          // For larger sets, run a separate count query to know how many of the base videos were already processed.
          let processedQuery = supabase
            .from('insta_content')
            .select('code', { count: 'exact' })
            .eq('is_watched', true)
            .gte('publish_date', videoData.publish_date)
            .neq('code', jobData.monitored_video)
            .in('code', processedArray);
          if (isRerun && lastProcessedDate) {
            processedQuery = processedQuery.gt('created_at', lastProcessedDate);
          }
          const { count: processedCount, error: processedError } =
            await processedQuery;
          if (processedError) {
            throw new HttpException(
              `Error counting processed videos: ${processedError.message}`,
              HttpStatus.INTERNAL_SERVER_ERROR,
            );
          }
          newVideosCount = totalCount - processedCount;
        }
      }
      if (newVideosCount <= 0) {
        this.logger.debug('No new videos to process');
        return { total: 0, dispatched: 0 };
      }
      /* 8. Update start_videos with the new batch count */
      if (isRerun) {
        // For reruns, preserve the first-run count and record only the new (delta) count.
        const firstRunCount =
          (jobData.start_videos && jobData.start_videos[0]) || '0';
        await supabase
          .from('ai_jobs')
          .update({
            start_videos: [String(firstRunCount), String(newVideosCount)],
          })
          .eq('id', jobId);
        await supabase.rpc('append_start_date', { job_id: jobId });
      } else {
        await Promise.all([
          supabase.rpc('append_start_video', {
            job_id: jobId,
            video_batch: newVideosCount,
          }),
          supabase.rpc('append_start_date', { job_id: jobId }),
        ]);
      }
      /* 9. Process videos in batches */
      const BATCH_SIZE = batchSize;
      const PAGE_SIZE = batchSize;
      let offset = 0;
      let hasMore = true;
      let batch: string[] = [];
      let totalVideos = 0;
      let dispatchedVideos = 0;
      const sendPromises: Promise<void>[] = [];
      while (hasMore) {
        let fetchQuery = supabase
          .from('insta_content')
          .select('code')
          .eq('is_watched', true)
          .gte('publish_date', videoData.publish_date)
          .neq('code', jobData.monitored_video)
          .range(offset, offset + PAGE_SIZE - 1);
        if (isRerun && lastProcessedDate) {
          fetchQuery = fetchQuery.gt('created_at', lastProcessedDate);
        }
        const { data: watchedVideos, error: watchedError } = await fetchQuery;
        if (watchedError) {
          throw new HttpException(
            `Error fetching watched videos: ${watchedError.message}`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        if (!watchedVideos || watchedVideos.length === 0) {
          break;
        }
        for (const video of watchedVideos) {
          if (!processedCodes.has(video.code)) {
            batch.push(video.code);
            totalVideos += 1;
            if (batch.length === BATCH_SIZE) {
              const messageBody = {
                job_id: jobId,
                monitored_shortcode: jobData.monitored_video,
                watched_shortcodes: [...batch],
                model: jobData.model.toLowerCase(),
                platform: 'instagram',
                extension: 'jpg',
                frame_details: true,
              };
              const promise = awsService
                .sendMessage(messageBody)
                .then(() => {
                  dispatchedVideos += batch.length;
                })
                .catch((err) => {
                  this.logger.error(
                    `Failed to send message batch: ${err.message}`,
                  );
                });
              sendPromises.push(promise);
              batch = [];
            }
          }
        }
        offset += PAGE_SIZE;
        if (watchedVideos.length < PAGE_SIZE) {
          hasMore = false;
        }
      }
      // Send any remaining videos
      if (batch.length > 0) {
        const messageBody = {
          job_id: jobId,
          monitored_shortcode: jobData.monitored_video,
          watched_shortcodes: [...batch],
          model: jobData.model.toLowerCase(),
          platform: 'instagram',
          extension: 'jpg',
          frame_details: true,
        };
        const promise = awsService
          .sendMessage(messageBody)
          .then(() => {
            dispatchedVideos += batch.length;
          })
          .catch((err) => {
            this.logger.error(`Failed to send final batch: ${err.message}`);
          });
        sendPromises.push(promise);
      }
      await Promise.all(sendPromises);
      if (this.debug) {
        this.logger.debug(
          `Job ${jobId} processed ${totalVideos} videos, dispatched ${dispatchedVideos}`,
        );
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

  /**
   * @description This function runs an AI job in background by sending messages to AWS SQS in series.
   * @param jobId {string}
   * @param batchSize {number}
   * @returns {Promise<void>}
   */
  async runJobInBackground(
    jobId: string,
    batchSize: number = 100,
  ): Promise<void> {
    const supabase = this.db.getClient();
    try {
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, model, published_date')
        .eq('id', jobId)
        .maybeSingle();
      if (jobError || !jobData) {
        throw new HttpException(
          `Error fetching job data: ${jobError?.message || 'No job found'}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (!MODELS?.includes(jobData.model?.toUpperCase())) {
        throw new HttpException(
          `Invalid model: ${jobData.model}`,
          HttpStatus.NOT_FOUND,
        );
      }
      const isoPublishDate = new Date(jobData.published_date).toISOString();
      // Mark as starting and fetch total
      const [updateRes, totalRes] = await Promise.all([
        supabase.from('ai_jobs').update({ state: 'STARTING' }).eq('id', jobId),
        supabase.rpc('get_total_content_count', { p_date: isoPublishDate }),
      ]);
      if (updateRes.error || totalRes.error) {
        throw new HttpException(
          `Error preparing job: ${
            totalRes.error?.message || updateRes.error?.message
          }`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      // Fire-and-forget async job continuation
      setImmediate(() =>
        this.processJobInBackground(
          jobId,
          jobData.monitored_video,
          batchSize,
          jobData.model,
        ),
      );
    } catch (error) {
      await supabase
        .from('ai_jobs')
        .update({ state: 'FAILED' })
        .eq('id', jobId);
      throw new HttpException(
        `Error running job: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Private helper method to process an AI job in the background.
   * @param jobId The job ID.
   * @param monitoredVideo The monitored shortcode.
   * @param batchSize The batch size.
   * @param model The model.
   */
  private async processJobInBackground(
    jobId: string,
    monitoredVideo: string,
    batchSize: number,
    model: string,
  ): Promise<void> {
    const supabase = this.db.getClient();
    const queueUrl = this.configService.get<string>('AWS_SSCD_MODEL_URL');
    const awsService = new AwsSqsService(this.configService, queueUrl);
    try {
      await Promise.all([
        supabase.rpc('append_processed_video', {
          job_id: jobId,
          video_batch: batchSize,
        }),
        supabase.rpc('append_start_date', { job_id: jobId }),
        awsService.onModuleInit(),
      ]);
      const { data: processed, error: processedError } = await supabase
        .from('ai_results')
        .select('watched_video')
        .eq('monitored_video', monitoredVideo);
      if (processedError) throw new Error(`Processed videos fetch failed`);
      const processedCodes = new Set(
        processed?.map((v) => v.watched_video) || [],
      );
      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', monitoredVideo)
        .maybeSingle();
      if (videoError) throw new Error(`Publish date fetch failed`);
      let offset = 0;
      let hasMore = true;
      let batch: string[] = [];
      const PAGE_SIZE = batchSize;
      const BATCH_SIZE = batchSize;
      const sendPromises: Promise<void>[] = [];
      let dispatchedVideos = 0;
      while (hasMore) {
        const { data: watched, error } = await supabase
          .from('insta_content')
          .select('code')
          .eq('is_watched', true)
          .gte('publish_date', videoData.publish_date)
          .neq('code', monitoredVideo)
          .range(offset, offset + PAGE_SIZE - 1);
        if (error) throw new Error(`Watched videos fetch failed`);
        if (!watched || watched.length === 0) break;
        for (const { code } of watched) {
          if (!processedCodes.has(code)) {
            batch.push(code);
            if (batch.length === BATCH_SIZE) {
              const msg = this.buildMessage(
                jobId,
                monitoredVideo,
                batch,
                model,
              );
              sendPromises.push(this.sendBatch(awsService, msg));
              dispatchedVideos += batch.length;
              batch = [];
            }
          }
        }
        offset += PAGE_SIZE;
        hasMore = watched.length === PAGE_SIZE;
      }
      if (batch.length > 0) {
        const msg = this.buildMessage(jobId, monitoredVideo, batch, model);
        sendPromises.push(this.sendBatch(awsService, msg));
        dispatchedVideos += batch.length;
      }
      await Promise.all(sendPromises);
      if (this.debug) {
        this.logger.debug(
          `Job ${jobId} completed. Dispatched: ${dispatchedVideos}`,
        );
      }
    } catch (err) {
      this.logger.error(`Background job ${jobId} failed: ${err.message}`);
      await supabase
        .from('ai_jobs')
        .update({ state: 'FAILED' })
        .eq('id', jobId);
    }
  }
}
