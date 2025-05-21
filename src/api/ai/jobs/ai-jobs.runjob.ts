// src/ai-jobs/ai-jobs.runjob.ts
import {
  Injectable,
  Logger,
  // OnModuleInit, // No longer needed for AwsSqsService initialization here
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { AwsSqsService } from '../../../aws/aws.sqs.service'; // Adjust path
import { sleep } from '../../../utils'; // Adjust path

// Your TypeORM entities
import { AiJob } from '../../../entities/ai-jobs.entity'; // Adjust path
import { InstaContent } from '../../../entities/content.entity'; // Adjust path
import { AiError } from '../../../entities/ai-errors.entity'; // Adjust path
import { AiJobsRun } from 'src/entities/ai-jobs-run.entity';

@Injectable()
export class AiJobRunnerService {
  // No longer implements OnModuleInit (unless needed for other reasons)
  public readonly logger = new Logger(AiJobRunnerService.name);
  private readonly batchSize = 100;
  private readonly pageLimit = 1000;
  private readonly sqsRetryCount = 5;
  private readonly sqsRetryDelay = 5000; // ms
  // AwsSqsService is now injected

  constructor(
    @InjectRepository(AiJob)
    private readonly aiJobRepository: Repository<AiJob>,
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
    @InjectRepository(AiError)
    private readonly aiErrorRepository: Repository<AiError>,
    private readonly awsSqsService: AwsSqsService, // Injected here
  ) {
    this.logger.log('AiJobRunnerService instantiated.');
    // If AwsSqsService needed any configuration that depends on ConfigService
    // and couldn't get it itself via its own constructor/onModuleInit,
    // you could pass some configuration here if necessary, but ideally
    // AwsSqsService is self-sufficient or configured in its own module.
  }

  // onModuleInit() is no longer needed here for AwsSqsService initialization
  // unless AiJobRunnerService has OTHER initialization logic of its own.

  async initializeJob(monitoredVideo: string, model: string): Promise<AiJob> {
    try {
      let job = await this.aiJobRepository.findOne({
        where: { monitoredVideo, model },
      });

      if (job) {
        this.logger.debug(`Re-run detected. Using existing job id: ${job.id}`);
        job.state = 'STARTING';
        // For a re-run, you might want to reset lastProcessedPublishDate to the job's original publishedDate
        // if you want to reprocess everything, or keep it to continue from where it left off.
        // The original logic didn't specify this for re-runs.
        // For now, only updating the state.
        // job.lastProcessedPublishDate = job.publishedDate; // Example of reset
        // job.startVideos = [];
        // job.startDates = [];
      } else {
        const monitoredContent = await this.instaContentRepository.findOne({
          where: { code: monitoredVideo },
          select: ['publishDate'],
        });

        if (!monitoredContent?.publishDate) {
          throw new NotFoundException(
            `Monitored content with code '${monitoredVideo}' not found or has no publish_date.`,
          );
        }

        const newJobData: Partial<AiJob> = {
          monitoredVideo,
          model,
          publishDate: monitoredContent.publishDate,
          lastProcessedPublishDate: monitoredContent.publishDate, // Start from the video's own publish date
          startVideos: [],
          startDates: [],
          state: 'STARTING',
          // Ensure default values for useGpu, threshold, etc., are set in the entity
          // or add them here if necessary.
        };
        job = this.aiJobRepository.create(newJobData);
        this.logger.debug(
          `Creating new job for ${monitoredVideo}, model ${model}`,
        );
      }

      await this.aiJobRepository.save(job);
      this.logger.debug(`Job ${job.id} saved with state: ${job.state}`);
      return job;
    } catch (error) {
      this.logger.error(
        `initializeJob failed for ${monitoredVideo}, ${model}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Failed to initialize job: ${error.message}`,
      );
    }
  }

  async *fetchWatchedVideos(
    thresholdDate: Date,
  ): AsyncGenerator<{ codes: string[]; lastPublishDateInPage: Date | null }> {
    let offset = 0;
    const safeThresholdDate =
      thresholdDate instanceof Date ? thresholdDate : new Date(thresholdDate);

    this.logger.debug(
      `WorkspaceWatchedVideos: Fetching from ${safeThresholdDate.toISOString()}`,
    );

    while (true) {
      try {
        const items = await this.instaContentRepository.find({
          select: ['code', 'publishDate'], // Keep publishDate for potential use in updating currentMaxPublishDate
          where: {
            isWatched: true,
            isExtracted: true, // Original logic included this
            publishDate: MoreThanOrEqual(safeThresholdDate),
          },
          order: { publishDate: 'ASC' }, // ASC to process chronologically
          skip: offset,
          take: this.pageLimit,
        });

        if (!items || items.length === 0) {
          this.logger.debug(
            `WorkspaceWatchedVideos: No more videos found at offset ${offset}.`,
          );
          break;
        }

        const codes = items.map((item) => item.code);
        const lastPublishDateInPage =
          items.length > 0 ? items[items.length - 1].publishDate : null;

        this.logger.debug(
          `WorkspaceWatchedVideos: Found ${codes.length} codes. Last date in page: ${lastPublishDateInPage?.toISOString()}`,
        );
        yield { codes, lastPublishDateInPage };

        if (items.length < this.pageLimit) {
          this.logger.debug('fetchWatchedVideos: Last page reached.');
          break;
        }
        offset += this.pageLimit;
      } catch (error) {
        this.logger.error(
          `Error fetching watched videos: ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          `Error fetching watched videos: ${error.message}`,
        );
      }
    }
  }

  async dispatchBatch(batch: string[], job: AiJob): Promise<void> {
    // awsSqsService is now injected and assumed to be ready.
    // No need to check if this.awsSqsService is defined if the injection is mandatory.
    // If AwsSqsService injection was optional (not common for a critical dependency),
    // then the check would be necessary.

    const messagePayload = {
      job_id: job.id,
      // job_run_id: null, // This runner doesn't create AiJobRun records itself. If needed, pass runId.
      monitored_shortcode: job.monitoredVideo,
      watched_shortcodes: batch,
      model: job.model.toLowerCase(),
      platform: 'instagram',
      extension: 'jpg',
      frame_details: true,
    };

    let attempt = 0;
    while (attempt < this.sqsRetryCount) {
      try {
        await this.awsSqsService.sendMessage(messagePayload); // Use the injected service
        this.logger.debug(
          `Successfully dispatched a batch of ${batch.length} videos for job ${job.id}`,
        );
        return;
      } catch (error) {
        attempt++;
        this.logger.error(
          `Attempt ${attempt} failed to dispatch batch for job ${job.id}: ${error.message}`,
        );
        if (attempt < this.sqsRetryCount) {
          await sleep(this.sqsRetryDelay);
        } else {
          const dispatchErrorMsg = `Failed to dispatch batch for job ${job.id} after ${this.sqsRetryCount} attempts: ${error.message}`;
          await this.recordError(
            job.id,
            null,
            batch.join(','),
            dispatchErrorMsg,
          );
          throw new InternalServerErrorException(dispatchErrorMsg);
        }
      }
    }
  }

  async updateJobMetrics(
    jobId: string, // Pass ID instead of full jobData to refetch latest
    newVideosCountInLatestRun: number,
    newMaxPublishDateProcessed: Date,
  ): Promise<void> {
    try {
      const job = await this.aiJobRepository.findOneBy({ id: jobId });
      if (!job) {
        this.logger.error(`Job ${jobId} not found for metrics update.`);
        throw new NotFoundException(
          `Job ${jobId} not found for metrics update.`,
        );
      }

      job.startVideos = [...(job.startVideos || []), newVideosCountInLatestRun];
      job.startDates = [...(job.startDates || []), new Date().toISOString()];
      job.lastProcessedPublishDate = newMaxPublishDateProcessed;
      // job.state = 'PROCESSING'; // Or 'COMPLETED' if this is the final update

      await this.aiJobRepository.save(job);
      this.logger.debug(
        `Job ${job.id} metrics updated: processed ${newVideosCountInLatestRun} videos in this run; new lastProcessedPublishDate: ${newMaxPublishDateProcessed.toISOString()}`,
      );
    } catch (error) {
      this.logger.error(
        `Error updating job metrics for ${jobId}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Error updating job metrics: ${error.message}`,
      );
    }
  }

  async recordError(
    jobId: string | null, // Allow null if the error is not job-specific
    jobRunId: string | null, // Added jobRunId
    watchedVideoCodes: string, // Renamed 'video' to 'watchedVideoCodes' for clarity
    errorMessageText: string, // Renamed 'errorMessage' to 'errorMessageText' to avoid conflict
  ): Promise<void> {
    try {
      const errorToSave: Partial<AiError> = {
        jobId: jobId || undefined, // TypeORM handles undefined as not inserting
        jobRunId: jobRunId || undefined,
        watchedVideo: watchedVideoCodes,
        errorMessage: errorMessageText,
      };
      const errorRecord = this.aiErrorRepository.create(errorToSave);
      await this.aiErrorRepository.save(errorRecord);
    } catch (dbError) {
      this.logger.error(
        `Failed to record error in ai_errors table for job ${jobId}: ${dbError.message}`,
        dbError.stack,
      );
    }
  }

  async runJob(
    monitoredVideo: string,
    model: string,
  ): Promise<{
    jobId: string;
    totalVideosFoundInRun: number;
    videosDispatchedInRun: number;
  }> {
    let totalVideosFoundThisRun = 0;
    let videosDispatchedThisRun = 0;
    let latestPublishDateProcessedThisRun: Date | null = null;
    let job: AiJob | null = null;

    try {
      job = await this.initializeJob(monitoredVideo, model);

      // Determine the threshold date for fetching watched videos.
      const thresholdDate = job.lastProcessedPublishDate || job.publishedDate;
      latestPublishDateProcessedThisRun = thresholdDate; // Initialize with the starting threshold

      this.logger.debug(
        `Job ${job.id}: Using threshold date ${thresholdDate.toISOString()} for fetching watched videos.`,
      );

      let sqsBatch: string[] = [];
      for await (const page of this.fetchWatchedVideos(thresholdDate)) {
        const { codes: videoCodesInPage, lastPublishDateInPage } = page;

        if (videoCodesInPage.length === 0) continue;

        totalVideosFoundThisRun += videoCodesInPage.length;

        // Update latestPublishDateProcessedThisRun with the date of the last video in the current page
        if (
          lastPublishDateInPage &&
          (!latestPublishDateProcessedThisRun ||
            lastPublishDateInPage > latestPublishDateProcessedThisRun)
        ) {
          latestPublishDateProcessedThisRun = lastPublishDateInPage;
        }

        for (const code of videoCodesInPage) {
          sqsBatch.push(code);
          if (sqsBatch.length >= this.batchSize) {
            await this.dispatchBatch(sqsBatch, job);
            videosDispatchedThisRun += sqsBatch.length;
            sqsBatch = [];
          }
        }
      }

      // Dispatch any remaining codes that didn't form a full batch.
      if (sqsBatch.length > 0) {
        await this.dispatchBatch(sqsBatch, job);
        videosDispatchedThisRun += sqsBatch.length;
      }

      let finalJobState = job.state; // Keep current state or update
      if (totalVideosFoundThisRun > 0 && latestPublishDateProcessedThisRun) {
        // Only update metrics if videos were found and a valid last processed date was determined
        await this.updateJobMetrics(
          job.id,
          totalVideosFoundThisRun,
          latestPublishDateProcessedThisRun,
        );
        finalJobState = 'PROCESSING_BATCHES'; // State indicates batches are in SQS
        this.logger.debug(
          `Job ${job.id}: Metrics updated. ${totalVideosFoundThisRun} videos found, ${videosDispatchedThisRun} dispatched.`,
        );
      } else {
        finalJobState = 'COMPLETED_NO_NEW_CONTENT'; // No new videos were found to process
        this.logger.debug(
          `Job ${job.id}: No new videos were found for processing.`,
        );
      }

      // Update the job's state after processing
      await this.aiJobRepository.update(
        { id: job.id },
        { state: finalJobState },
      );

      this.logger.debug(
        `Job ${job.id} (${monitoredVideo}, ${model}) finished dispatch phase: Total found this run: ${totalVideosFoundThisRun}, Dispatched this run: ${videosDispatchedThisRun}. Final state for this phase: ${finalJobState}`,
      );

      return {
        jobId: job.id,
        totalVideosFoundInRun: totalVideosFoundThisRun, // Renamed for clarity
        videosDispatchedInRun: videosDispatchedThisRun,
      };
    } catch (error) {
      this.logger.error(
        `Job run failed for ${monitoredVideo}, ${model}: ${error.message}`,
        error.stack,
      );
      if (job?.id) {
        // Attempt to mark the job as FAILED
        try {
          await this.aiJobRepository.update(
            { id: job.id },
            { state: 'FAILED' },
          );
        } catch (updateError) {
          this.logger.error(
            `Failed to update job ${job.id} state to FAILED: ${updateError.message}`,
          );
        }
      }
      // Re-throw the exception so the caller (e.g., Bull processor) knows it failed.
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Job run failed: ${error.message}`,
      );
    }
  }
}
