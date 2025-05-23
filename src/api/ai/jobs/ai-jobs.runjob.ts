import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '../../../database/supabase.service';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { sleep } from '../../../utils';

interface JobData {
  id: string;
  monitored_video: string;
  model: string;
  published_date: string;
  last_processed_publish_date?: string;
  start_videos: number[];
  start_dates: string[];
  end_videos: number[];
  end_dates: string[];
  state: string;
}

@Injectable()
export class AiJobRunnerService implements OnModuleInit {
  public readonly logger = new Logger(AiJobRunnerService.name);
  private readonly batchSize = 100; // SQS message payload batch size
  private readonly pageLimit = 1000; // pagination limit for DB queries
  private readonly sqsRetryCount = 5; // times
  private readonly sqsRetryDelay = 5000; // ms
  private readonly supabase: SupabaseClient;
  private awsSqsService: AwsSqsService;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
  ) {
    this.supabase = supabaseService.getClient();
  }

  async onModuleInit() {
    const queueUrl = this.configService.get<string>('AWS_SSCD_MODEL_URL');
    this.awsSqsService = new AwsSqsService(this.configService, queueUrl);
    await this.awsSqsService.onModuleInit();
  }

  /**
   * Initialize a job. Check if the job already exists by monitored_video & model.
   * If it exists, update its state to STARTING (and use it for a rerun).
   * Otherwise, create a new job record.
   */
  async initializeJob(monitoredVideo: string, model: string): Promise<JobData> {
    try {
      // Check for an existing job for the same monitored video and model.
      const { data: existingJob, error: existingJobError } = await this.supabase
        .from('ai_jobs')
        .select('*')
        .eq('monitored_video', monitoredVideo)
        .eq('model', model)
        .maybeSingle();

      if (existingJobError) {
        throw new HttpException(
          `Error fetching existing job: ${existingJobError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      let job: JobData;
      if (existingJob) {
        // If job exists, then it is a rerun.
        job = existingJob;
        this.logger.debug(`Rerun detected. Using existing job id: ${job.id}`);
        // Update the state to STARTING and leave other metrics intact.
        const { error: updateError } = await this.supabase
          .from('ai_jobs')
          .update({ state: 'STARTING' })
          .eq('id', job.id);
        if (updateError) {
          throw new HttpException(
            `Error updating job state: ${updateError.message}`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
      } else {
        // Create new job.
        const { data: monitoredData, error: monitoredError } =
          await this.supabase
            .from('insta_content')
            .select('publish_date')
            .eq('code', monitoredVideo)
            .maybeSingle();

        if (monitoredError || !monitoredData) {
          throw new HttpException(
            `Error fetching monitored video data: ${
              monitoredError?.message || 'Monitored data not found'
            }`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        const newJobData = {
          monitored_video: monitoredVideo,
          model,
          published_date: monitoredData.publish_date,
          last_processed_publish_date: monitoredData.publish_date,
          start_videos: [],
          start_dates: [],
          end_videos: [],
          end_dates: [],
          state: 'STARTING',
        };

        const { data: newJob, error: newJobError } = await this.supabase
          .from('ai_jobs')
          .insert(newJobData)
          .select()
          .maybeSingle();

        if (newJobError || !newJob) {
          throw new HttpException(
            `Error creating new job: ${
              newJobError?.message || 'No job returned'
            }`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        job = newJob;
        this.logger.debug(`Created new job id: ${job.id}`);
      }
      return job;
    } catch (error) {
      this.logger.error(`initializeJob failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Async generator to fetch watched video codes in pages,
   * using the threshold date (the lower bound).
   */
  async *fetchWatchedVideos(thresholdDate: string): AsyncGenerator<string[]> {
    let offset = 0;
    while (true) {
      const { data, error } = await this.supabase
        .from('insta_content')
        .select('code, publish_date')
        .eq('is_watched', true)
        .eq('is_extracted', true)
        .gte('publish_date', thresholdDate)
        .order('publish_date', { ascending: true })
        .range(offset, offset + this.pageLimit - 1);
      if (error) {
        this.logger.error(`Error fetching watched videos: ${error.message}`);
        throw new HttpException(
          `Error fetching watched videos: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (!data || data.length === 0) {
        break;
      }
      // yield just the codes for processing.
      const codes = data.map((item: any) => item.code);
      yield codes;
      if (data.length < this.pageLimit) {
        break;
      }
      offset += this.pageLimit;
    }
  }

  /**
   * Dispatch a batch of video codes to AWS SQS with retry logic.
   * In case of final failure after retries, record the error in ai_errors.
   */
  async dispatchBatch(batch: string[], jobData: JobData): Promise<void> {
    const messagePayload = {
      job_id: jobData.id,
      monitored_shortcode: jobData.monitored_video,
      watched_shortcodes: batch,
      model: jobData.model.toLowerCase(),
      platform: 'instagram',
      extension: 'jpg',
      frame_details: true,
    };

    let attempt = 0;
    while (attempt < this.sqsRetryCount) {
      try {
        await this.awsSqsService.sendMessage(messagePayload);
        this.logger.debug(
          `Successfully dispatched a batch of ${batch.length} videos for job ${jobData.id}`,
        );
        return; // successful dispatch, exit the retry loop
      } catch (error) {
        attempt++;
        this.logger.error(
          `Attempt ${attempt} failed to dispatch batch for job ${jobData.id}: ${error.message}`,
        );
        if (attempt < this.sqsRetryCount) {
          await sleep(this.sqsRetryDelay);
        } else {
          // After all retries have been exhausted, record the error.
          await this.recordError(jobData.id, batch.join(','), error.message);
          throw new HttpException(
            `Failed to dispatch batch after ${this.sqsRetryCount} attempts.`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
      }
    }
  }

  /**
   * Update the job record with the new batch count and the latest processed publish date.
   * This updates start_videos and start_dates arrays, and also the last_processed_publish_date.
   */
  async updateJobMetrics(
    jobData: JobData,
    newVideosCount: number,
    newMaxPublishDate: string,
  ): Promise<void> {
    // Append new metrics to the existing arrays.
    const updatedStartVideos = [
      ...(jobData.start_videos || []),
      newVideosCount,
    ];
    const updatedStartDates = [
      ...(jobData.start_dates || []),
      new Date().toISOString(),
    ];

    // Update the job record.
    const { error } = await this.supabase
      .from('ai_jobs')
      .update({
        start_videos: updatedStartVideos,
        start_dates: updatedStartDates,
        last_processed_publish_date: newMaxPublishDate,
      })
      .eq('id', jobData.id);

    if (error) {
      this.logger.error(`Error updating job metrics: ${error.message}`);
      throw new HttpException(
        `Error updating job metrics: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    this.logger.debug(
      `Job ${jobData.id} metrics updated: processed ${newVideosCount} videos; new threshold: ${newMaxPublishDate}`,
    );
  }

  /**
   * Record an error in the ai_errors table.
   */
  async recordError(
    jobId: string,
    video: string,
    errorMessage: string,
  ): Promise<void> {
    const errorPayload = {
      job_id: jobId,
      video,
      error: errorMessage,
    };
    const { error } = await this.supabase
      .from('ai_errors')
      .insert(errorPayload);

    if (error) {
      this.logger.error(`Error recording error in ai_errors: ${error.message}`);
    }
  }

  /**
   * The main orchestration function that runs the job.
   * It handles both new jobs and reruns.
   */
  async runJob(
    monitoredVideo: string,
    model: string,
  ): Promise<{ total: number; dispatched: number }> {
    let totalVideos = 0;
    let dispatchedVideos = 0;
    let currentMaxPublishDate: string = '';

    try {
      // 1. Initialize job (create new or use existing)
      const jobData = await this.initializeJob(monitoredVideo, model);

      // 2. Determine the threshold for fetching watched videos.
      // If this is a new job, threshold is the monitored video's published_date.
      // For a rerun, use the last_processed_publish_date.
      const threshold =
        jobData.last_processed_publish_date || jobData.published_date;

      this.logger.debug(
        `Using threshold date ${threshold} for fetching watched videos.`,
      );

      // 3. Process watched videos in pages (using async generator).
      let batch: string[] = [];
      for await (const videoCodes of this.fetchWatchedVideos(threshold)) {
        // Update the running totals.
        totalVideos += videoCodes.length;

        // Update currentMaxPublishDate if available from this page.
        // In this example, we assume that the page is ordered in ascending publish_date
        // so the last video of the page has the highest date.
        if (videoCodes.length > 0) {
          // We need to fetch the publish_date for the last record.
          // For simplicity, re-querying the last item here. In a real-world case, you might refactor
          // the generator to yield objects that include both code and publish_date.
          const lastCode = videoCodes[videoCodes.length - 1];
          const { data: lastItem, error: lastItemError } = await this.supabase
            .from('insta_content')
            .select('publish_date')
            .eq('code', lastCode)
            .maybeSingle();
          if (lastItemError) {
            this.logger.error(
              `Error fetching publish_date for ${lastCode}: ${lastItemError.message}`,
            );
          } else if (lastItem?.publish_date) {
            currentMaxPublishDate = lastItem.publish_date;
          }
        }

        // Accumulate codes into batches.
        for (const code of videoCodes) {
          batch.push(code);
          if (batch.length >= this.batchSize) {
            await this.dispatchBatch(batch, jobData);
            dispatchedVideos += batch.length;
            batch = [];
          }
        }
      }

      // Dispatch any remaining codes that didn't form a full batch.
      if (batch.length > 0) {
        await this.dispatchBatch(batch, jobData);
        dispatchedVideos += batch.length;
      }

      // 4. Update job metrics, only if we processed any videos.
      if (totalVideos > 0 && currentMaxPublishDate) {
        await this.updateJobMetrics(
          jobData,
          totalVideos,
          currentMaxPublishDate,
        );
      } else {
        this.logger.debug(`No new videos were found for processing.`);
      }

      this.logger.debug(
        `Job ${jobData.id} completed: processed ${totalVideos} videos, dispatched ${dispatchedVideos}.`,
      );

      return { total: totalVideos, dispatched: dispatchedVideos };
    } catch (error) {
      this.logger.error(`Job run failed: ${error.message}`);
      throw error;
    }
  }
}
