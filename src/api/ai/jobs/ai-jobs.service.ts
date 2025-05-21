// src/ai-jobs/ai-jobs.service.ts
import {
  Injectable,
  NotFoundException,
  Logger,
  InternalServerErrorException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, IsNull, Not, In } from 'typeorm';

import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { getSscdLambdaExpCost } from '../../../aws/utils';
import { MODELS } from '../../../models/models';
import { sleep } from '../../../utils'; // Assuming sleep is in utils

import { AiJob } from '../../../entities/ai-jobs.entity';
import { AiJobsRun } from '../../../entities/ai-jobs-run.entity';
import { InstaContent } from '../../../entities/content.entity';
import { AiError } from '../../../entities/ai-errors.entity';

import {
  GetAiJobsQueryDto,
  GetAiJobsResponseDto,
  PatchAiJobDto,
  UpdateAiJobDto, // Replaces UpdateJobThresholdDto for more general updates
  QueueAiJobDto, // Renamed from StartJobDto for clarity if queueing
  MonitoredVideoGroupDto,
  GetMonitoredVideosResponseDto,
  RunJobResultDto, // If runJob returns more structured data
  AiJobBasicResponseDto, // For returning AiJob data
} from './dto/ai-jobs.dto';
import {
  CreateAiJobsRunInternalDto, // For internal creation of AiJobsRun
  UpdateAiJobsRunInternalDto, // For internal updates of AiJobsRun
  AiJobsRunBasicResponseDto,
  GetAiJobRunsResponseDto,
} from './dto/ai-jobs-run.dto';

const AI_JOB_RUN_SQS_BATCH_SIZE = 1000; // From original file

@Injectable()
export class AiJobsService {
  private readonly logger = new Logger(AiJobsService.name);
  private readonly debug: boolean;

  constructor(
    @InjectRepository(AiJob)
    private readonly aiJobRepository: Repository<AiJob>,
    @InjectRepository(AiJobsRun)
    private readonly aiJobsRunRepository: Repository<AiJobsRun>,
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
    @InjectRepository(AiError)
    private readonly aiErrorRepository: Repository<AiError>,
    private readonly configService: ConfigService,
    private readonly awsSqsService: AwsSqsService, // Direct injection for SQS
  ) {
    this.debug = this.configService.get<boolean>('DEBUG') ?? false;
    this.logger.log('AiJobsService (Supabase-style refactor) instantiated.');
  }

  // Method to create the AiJob definition (was postAiJob)
  private async createAiJobEntity(dto: QueueAiJobDto): Promise<AiJob> {
    const { monitoredVideo, model, useGpu, threshold } = dto;

    if (!MODELS?.includes(model.toUpperCase())) {
      throw new BadRequestException(`Invalid model: ${model}`);
    }

    const jobExists = await this.aiJobRepository.findOne({
      where: { monitoredVideo, model, useGpu: useGpu ?? false },
    });

    if (jobExists) {
      throw new ConflictException(
        `Duplicate job: An AiJob already exists for video ${monitoredVideo} with model ${model} and use_gpu ${useGpu ?? false}`,
      );
    }

    const content = await this.instaContentRepository.findOne({
      where: { code: monitoredVideo },
      select: ['publishDate'],
    });

    if (!content?.publishDate) {
      throw new NotFoundException(
        `InstaContent with code ${monitoredVideo} not found or has no publish date.`,
      );
    }

    const newJobPayload: Partial<AiJob> = {
      monitoredVideo,
      model,
      useGpu: useGpu ?? false,
      publishDate: content.publishDate,
      threshold: threshold ?? 0.5,
      // AiJob entity does not have 'state' column as per user's DB schema
    };
    const aiJob = this.aiJobRepository.create(newJobPayload);
    return this.aiJobRepository.save(aiJob);
  }

  // Public method to start a job (creates AiJob and runs the first AiJobsRun)
  async startJobWorkflow(dto: QueueAiJobDto): Promise<{
    aiJob: AiJobBasicResponseDto;
    aiJobRun: AiJobsRunBasicResponseDto;
  }> {
    const aiJobEntity = await this.createAiJobEntity(dto); // Ensures AiJob is created

    // Now execute the first run for this job
    const aiJobRunEntity = await this.executeJobRun(aiJobEntity.id); // Changed name from runJob to avoid conflict with Bull convention

    const { runs: _, ...jobDetails } = aiJobEntity; // Exclude 'runs' property for the response

    return {
      aiJob: jobDetails as AiJobBasicResponseDto,
      aiJobRun: aiJobRunEntity as AiJobsRunBasicResponseDto,
    };
  }

  // Internal method to execute a job run (was runJob in original service)
  // This is the method that would be called by Bull processor if we were using it,
  // or directly by startJobWorkflow as per original logic.
  public async executeJobRun(jobId: string): Promise<AiJobsRun> {
    // Made public for potential call from processor in future
    if (
      !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
        jobId,
      )
    ) {
      throw new BadRequestException(`Invalid UUID for jobId: ${jobId}`);
    }

    const aiJob = await this.aiJobRepository.findOneBy({ id: jobId });
    if (!aiJob) {
      throw new NotFoundException(`AiJob with ID ${jobId} not found`);
    }

    const lastAiJobRun = await this.getLastAiJobRunForJob(jobId);
    let comparisonsToProcess = 0;

    // Determine starting point for fetching InstaContent
    // This should be the publishDate of the AiJob if no successful runs,
    // or the last_published_date of the last successful run.
    const dateToCompareFrom =
      lastAiJobRun?.lastPublishedDate || aiJob.publishDate;

    const watchedVideosStats =
      await this.getWatchedVideosStatsByDate(dateToCompareFrom);

    if (lastAiJobRun && watchedVideosStats.watched_videos_after === 0) {
      // If there was a previous run, and no new videos since then, log and potentially create a "no new content" run
      this.logger.log(
        `No newer watched videos found for job ${jobId} since last run's progress at ${dateToCompareFrom.toISOString()}`,
      );
      // Optionally create an AiJobsRun record with 'COMPLETED_NO_NEW_CONTENT' state
      const noNewContentRun = this.aiJobsRunRepository.create({
        jobId: jobId,
        aiJob: aiJob,
        comparisonsToProcess: 0,
        comparisonsProcessed: 0,
        state: 'COMPLETED_NO_NEW_CONTENT',
        startedAt: new Date(),
        finishedAt: new Date(),
        lastPublishedDate: dateToCompareFrom, // The date up to which we checked
      });
      return this.aiJobsRunRepository.save(noNewContentRun);
    }
    if (!lastAiJobRun && watchedVideosStats.watched_videos_after === 0) {
      // First run, and no videos found after the job's publishDate
      this.logger.log(
        `No watched videos found for job ${jobId} after its publish date ${aiJob.publishDate.toISOString()}`,
      );
      const noContentRun = this.aiJobsRunRepository.create({
        jobId: jobId,
        aiJob: aiJob,
        comparisonsToProcess: 0,
        comparisonsProcessed: 0,
        state: 'COMPLETED_NO_NEW_CONTENT',
        startedAt: new Date(),
        finishedAt: new Date(),
        lastPublishedDate: aiJob.publishDate,
      });
      return this.aiJobsRunRepository.save(noContentRun);
    }

    comparisonsToProcess = watchedVideosStats.watched_videos_after;

    const createRunDto: Partial<AiJobsRun> = {
      jobId: jobId,
      aiJob: aiJob, // Link the AiJob entity
      comparisonsToProcess: comparisonsToProcess,
      state: 'STARTING',
      estimatedCost: getSscdLambdaExpCost(comparisonsToProcess),
      startedAt: new Date(),
    };
    let currentRun = this.aiJobsRunRepository.create(createRunDto);
    currentRun = await this.aiJobsRunRepository.save(currentRun);
    this.logger.log(
      `Created AiJobsRun ${currentRun.id} for AiJob ${jobId} with state STARTING`,
    );

    try {
      // The original TODO was to run this in background.
      // For direct translation, we await it.
      const processRunOutput = await this.processAndDispatchWatchedVideos(
        currentRun,
        aiJob,
        dateToCompareFrom, // date to start fetching videos from
        comparisonsToProcess, // total videos expected from dateToCompareFrom
      );

      currentRun.comparisonsProcessed = processRunOutput.dispatchedCount;
      currentRun.comparisonsFailed =
        processRunOutput.totalVideosFound - processRunOutput.dispatchedCount; // totalVideosFound from this run
      currentRun.lastVideoCode = processRunOutput.lastProcessedCode;
      currentRun.lastPublishedDate = processRunOutput.lastProcessedDate;
      currentRun.finishedAt = new Date();
      currentRun.state =
        processRunOutput.dispatchedCount ===
          processRunOutput.totalVideosFound &&
        processRunOutput.totalVideosFound > 0
          ? 'COMPLETED_DISPATCH'
          : processRunOutput.totalVideosFound > 0
            ? 'PARTIAL_DISPATCH_ERROR'
            : 'COMPLETED_NO_VIDEOS_PROCESSED';
      if (processRunOutput.totalVideosFound === 0 && comparisonsToProcess > 0) {
        currentRun.state = 'ERROR_NO_VIDEOS_FOUND_UNEXPECTEDLY'; // Expected videos but found none
      }
    } catch (processingError) {
      this.logger.error(
        `Error during processAndDispatchWatchedVideos for run ${currentRun.id}: ${processingError.message}`,
        processingError.stack,
      );
      currentRun.state = 'FAILED';
      currentRun.finishedAt = new Date();
      await this.recordRunError(
        currentRun.id,
        jobId,
        'PROCESS_AND_DISPATCH_EXCEPTION',
        processingError.message,
      );
    }

    return this.aiJobsRunRepository.save(currentRun);
  }

  private async processAndDispatchWatchedVideos(
    currentRun: AiJobsRun,
    aiJob: AiJob,
    thresholdDate: Date,
    expectedVideosThisRun: number, // Total videos expected from thresholdDate for this run
  ): Promise<{
    totalVideosFound: number;
    dispatchedCount: number;
    lastProcessedDate: Date | null;
    lastProcessedCode: string | null;
  }> {
    let dispatchedCount = 0;
    let totalVideosFoundInGenerator = 0;
    let latestDateProcessedInThisRun: Date | null = thresholdDate;
    let latestCodeProcessedInThisRun: string | null = null;

    this.logger.debug(
      `Run ${currentRun.id}: Starting video fetch from ${thresholdDate.toISOString()}`,
    );

    let sqsBatch: string[] = [];
    for await (const page of this.fetchWatchedVideosForRun(thresholdDate)) {
      // fetchWatchedVideosForRun is the generator
      const { codes: videoCodesInPage, lastPublishDateInPage } = page;
      if (videoCodesInPage.length === 0) continue;

      totalVideosFoundInGenerator += videoCodesInPage.length;
      if (
        lastPublishDateInPage &&
        (!latestDateProcessedInThisRun ||
          lastPublishDateInPage > latestDateProcessedInThisRun)
      ) {
        latestDateProcessedInThisRun = lastPublishDateInPage;
      }

      for (const code of videoCodesInPage) {
        sqsBatch.push(code);
        if (sqsBatch.length >= AI_JOB_RUN_SQS_BATCH_SIZE) {
          await this.dispatchBatchToSqs(sqsBatch, aiJob, currentRun); // Pass currentRun
          dispatchedCount += sqsBatch.length;
          latestCodeProcessedInThisRun = code; // Last code of the dispatched batch

          // Update run progress intermittently
          currentRun.comparisonsProcessed = dispatchedCount;
          currentRun.lastVideoCode = latestCodeProcessedInThisRun;
          currentRun.lastPublishedDate = latestDateProcessedInThisRun;
          currentRun.state = 'PROCESSING_DISPATCH';
          await this.aiJobsRunRepository.save(currentRun);
          sqsBatch = [];
        }
      }
    }

    if (sqsBatch.length > 0) {
      await this.dispatchBatchToSqs(sqsBatch, aiJob, currentRun);
      dispatchedCount += sqsBatch.length;
      latestCodeProcessedInThisRun = sqsBatch[sqsBatch.length - 1];
      // lastPublishedDate is already updated from the generator's last page
    }

    this.logger.log(
      `Run ${currentRun.id}: Found ${totalVideosFoundInGenerator} videos, dispatched ${dispatchedCount} videos.`,
    );
    // Note: totalVideosFoundInGenerator might differ from expectedVideosThisRun if content changed during processing.
    // The `comparisonsToProcess` in AiJobsRun was set based on `expectedVideosThisRun`.

    return {
      totalVideosFound: totalVideosFoundInGenerator,
      dispatchedCount,
      lastProcessedDate: latestDateProcessedInThisRun,
      lastProcessedCode: latestCodeProcessedInThisRun,
    };
  }

  private async dispatchBatchToSqs(
    batch: string[],
    job: AiJob,
    currentRun: AiJobsRun,
  ): Promise<void> {
    const messagePayload = {
      job_id: job.id,
      job_run_id: currentRun.id,
      monitored_shortcode: job.monitoredVideo,
      watched_shortcodes: batch,
      model: job.model.toLowerCase(),
      frame_details: true,
      platform: 'instagram',
      extension: 'jpg',
    };

    let attempt = 0;
    while (attempt < SQS_RETRY_COUNT) {
      try {
        await this.awsSqsService.sendMessage(messagePayload);
        this.logger.debug(
          `Batch of ${batch.length} videos dispatched for job ${job.id}, run ${currentRun.id}`,
        );
        return;
      } catch (error) {
        attempt++;
        this.logger.error(
          `Attempt ${attempt} failed to dispatch SQS batch for job ${job.id}, run ${currentRun.id}: ${error.message}`,
        );
        if (attempt < SQS_RETRY_COUNT) {
          await sleep(SQS_RETRY_DELAY);
        } else {
          const errMsg = `Failed to dispatch SQS batch for job ${job.id}, run ${currentRun.id} after ${SQS_RETRY_COUNT} attempts: ${error.message}`;
          await this.recordRunError(
            currentRun.id,
            job.id,
            batch.join(','),
            errMsg,
          );
          // This error will propagate up and should fail the current AiJobsRun
          throw new InternalServerErrorException(errMsg);
        }
      }
    }
  }

  private async *fetchWatchedVideosForRun(
    thresholdDate: Date,
  ): AsyncGenerator<{ codes: string[]; lastPublishDateInPage: Date | null }> {
    let offset = 0;
    const safeThresholdDate =
      thresholdDate instanceof Date ? thresholdDate : new Date(thresholdDate);

    while (true) {
      try {
        const items = await this.instaContentRepository.find({
          select: ['code', 'publishDate'],
          where: {
            isWatched: true,
            isExtracted: true,
            publishDate: MoreThanOrEqual(safeThresholdDate),
          },
          order: { publishDate: 'ASC' },
          skip: offset,
          take: AI_JOB_RUN_DB_PAGE_LIMIT,
        });

        if (!items || items.length === 0) break;

        const codes = items.map((item) => item.code);
        const lastPublishDateInPage =
          items.length > 0 ? items[items.length - 1].publishDate : null;
        yield { codes, lastPublishDateInPage };

        if (items.length < AI_JOB_RUN_DB_PAGE_LIMIT) break;
        offset += AI_JOB_RUN_DB_PAGE_LIMIT;
      } catch (error) {
        this.logger.error(
          `Error in fetchWatchedVideosForRun: ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          `Error in fetchWatchedVideosForRun: ${error.message}`,
        );
      }
    }
  }

  private buildSqsMessage(
    // Renamed from buildMessage to be more specific
    jobId: string,
    runId: string,
    monitoredShortcode: string,
    batchCodes: string[],
    model: string,
  ) {
    return {
      job_id: jobId,
      job_run_id: runId,
      monitored_shortcode: monitoredShortcode,
      watched_shortcodes: [...batchCodes],
      model: model.toLowerCase(),
      frame_details: true,
      platform: 'instagram',
      extension: 'jpg',
    };
  }

  private async recordRunError(
    runId: string,
    jobId: string | null,
    watchedVideoCodes: string,
    errorMessageText: string,
  ): Promise<void> {
    try {
      const errorToSave: Partial<AiError> = {
        jobRunId: runId,
        jobId,
        watchedVideo: watchedVideoCodes,
        error_message: errorMessageText,
      };
      const errorRecord = this.aiErrorRepository.create(errorToSave);
      await this.aiErrorRepository.save(errorRecord);
    } catch (dbError) {
      this.logger.error(
        `Failed to record error in ai_errors for run ${runId}, job ${jobId}: ${dbError.message}`,
        dbError.stack,
      );
    }
  }

  // --- CRUD and other methods from original AiJobsService ---
  // These are mostly direct translations from Supabase to TypeORM

  async getAiJobs(queryDto: GetAiJobsQueryDto): Promise<GetAiJobsResponseDto> {
    const { offset = 0, limit = 10, search } = queryDto;
    const qb = this.aiJobRepository.createQueryBuilder('ai_job');
    if (search) {
      // Assuming search on 'name' or 'monitoredVideo'. 'name' is not in user's ai_jobs table.
      // Let's search on monitoredVideo or model.
      qb.where(
        'ai_job.monitoredVideo ILIKE :search OR ai_job.model ILIKE :search',
        { search: `%${search}%` },
      );
    }
    try {
      const [data, total] = await qb
        .orderBy('ai_job.createdAt', 'DESC')
        .skip(offset)
        .take(limit)
        .getManyAndCount();
      const responseData = data.map((job) => {
        const { runs, ...jobDetails } = job; // Exclude 'runs' if it's loaded and not needed in basic list
        return jobDetails as AiJobBasicResponseDto;
      });
      return { data: responseData, total };
    } catch (error) {
      this.logger.error(
        `Error fetching AI jobs: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve AI jobs.');
    }
  }

  // Was postAiJobRun in original, now internal for creating AiJobsRun entities
  private async internalCreateAiJobsRun(
    dto: CreateAiJobsRunInternalDto,
  ): Promise<AiJobsRun> {
    try {
      const newRun = this.aiJobsRunRepository.create(dto);
      return await this.aiJobsRunRepository.save(newRun);
    } catch (error) {
      this.logger.error(
        `Error creating AiJobsRun: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to create AiJobsRun.');
    }
  }

  // Was updateAiJobRun in original, now internal for updating AiJobsRun entities
  private async internalUpdateAiJobsRun(
    runId: string,
    dto: UpdateAiJobsRunInternalDto,
  ): Promise<AiJobsRun> {
    const run = await this.aiJobsRunRepository.preload({ id: runId, ...dto });
    if (!run) {
      throw new NotFoundException(
        `AiJobsRun with ID ${runId} not found for update.`,
      );
    }
    try {
      return await this.aiJobsRunRepository.save(run);
    } catch (error) {
      this.logger.error(
        `Error updating AiJobsRun ${runId}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update AiJobsRun.');
    }
  }

  // Was verifyAiJob
  async verifyAiJobExists(
    monitoredVideo: string,
    model: string,
    useGpu: boolean,
  ): Promise<boolean> {
    const count = await this.aiJobRepository.count({
      where: { monitoredVideo, model, useGpu },
    });
    return count > 0;
  }

  // Was getAiJob
  async getAiJobDetails(id: string): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job) {
      throw new NotFoundException(`AiJob with ID ${id} not found`);
    }
    const { runs, ...jobDetails } = job;
    return jobDetails as AiJobBasicResponseDto;
  }

  // Was getAiJobsByCode
  async getAiJobsByMonitoredVideoCode(
    code: string,
  ): Promise<AiJobBasicResponseDto[]> {
    const jobs = await this.aiJobRepository.find({
      where: { monitoredVideo: code },
    });
    return jobs.map((job) => {
      const { runs, ...jobDetails } = job;
      return jobDetails as AiJobBasicResponseDto;
    });
  }

  // Was putAiJob
  async replaceAiJob(id: string, dto: AiJob): Promise<AiJobBasicResponseDto> {
    // DTO should be specific for replacement
    // This is a full replacement. Ensure DTO has all required fields or handle partials carefully.
    const jobToUpdate = await this.getAiJobDetails(id); // Ensures it exists
    const updatedJobPayload = this.aiJobRepository.create({
      ...jobToUpdate,
      ...dto,
      id,
    }); // Spread DTO over existing to keep ID

    try {
      const savedJob = await this.aiJobRepository.save(updatedJobPayload);
      const { runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error) {
      this.logger.error(
        `Error replacing AiJob ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to replace AiJob.');
    }
  }

  // Was patchAiJob
  async partialUpdateAiJob(
    id: string,
    dto: PatchAiJobDto,
  ): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job) {
      throw new NotFoundException(`AiJob with ID ${id} not found for patch.`);
    }
    this.aiJobRepository.merge(job, dto);
    try {
      const savedJob = await this.aiJobRepository.save(job);
      const { runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error) {
      this.logger.error(
        `Error patching AiJob ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to patch AiJob.');
    }
  }

  async deleteAiJobWithRuns(id: string): Promise<void> {
    // Renamed to clarify it might delete runs due to cascade
    const result = await this.aiJobRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(
        `AiJob with ID ${id} not found for deletion.`,
      );
    }
  }

  // Was getLastAiJobRun
  async getLastAiJobRunForJob(jobId: string): Promise<AiJobsRun | null> {
    return this.aiJobsRunRepository.findOne({
      where: { jobId },
      order: { createdAt: 'DESC' },
    });
  }

  // Was getAiJobRuns
  async getAllRunsForJob(
    jobId: string,
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetAiJobRunsResponseDto> {
    await this.getAiJobDetails(jobId); // Ensure parent job exists
    const { offset = 0, limit = 10 } = queryDto;
    const [data, totalInJob] = await this.aiJobsRunRepository.findAndCount({
      where: { jobId },
      order: { createdAt: 'DESC' },
      skip: offset,
      take: limit,
    });
    return {
      data: data.map((r) => r as AiJobsRunBasicResponseDto),
      totalInJob,
    };
  }

  // Was getAiJobRunById
  async getSpecificAiJobRun(
    jobId: string,
    runId: string,
  ): Promise<AiJobsRunBasicResponseDto> {
    const run = await this.aiJobsRunRepository.findOne({
      where: { id: runId, jobId },
    });
    if (!run) {
      throw new NotFoundException(
        `AiJobsRun with ID ${runId} for job ${jobId} not found.`,
      );
    }
    return run as AiJobsRunBasicResponseDto;
  }

  // --- Statistics and Utility Methods (Translated) ---
  // (Methods like getVideosToCompareStatsByShortcode, etc. from original follow here)
  // (These are mostly queries to InstaContent or AiJobs/AiJobsRun tables)

  async getVideosToCompareStatsByMonitoredVideo(shortcode: string): Promise<{
    published_at: Date;
    total_watched_after: number;
    downloaded_after: number;
    extracted_after: number;
  }> {
    const monitoredContent = await this.instaContentRepository.findOne({
      where: { code: shortcode, isMonitored: true },
      select: ['publishDate'],
    });

    if (!monitoredContent?.publishDate) {
      throw new NotFoundException(
        `Monitored InstaContent with code ${shortcode} not found or has no publish date.`,
      );
    }
    const referenceDate = monitoredContent.publishDate;

    const total_watched_after = await this.instaContentRepository.count({
      where: { isWatched: true, publishDate: MoreThanOrEqual(referenceDate) },
    });
    const downloaded_after = await this.instaContentRepository.count({
      where: {
        isWatched: true,
        isDownloaded: true,
        publishDate: MoreThanOrEqual(referenceDate),
      },
    });
    const extracted_after = await this.instaContentRepository.count({
      where: {
        isWatched: true,
        isDownloaded: true,
        isExtracted: true,
        publishDate: MoreThanOrEqual(referenceDate),
      },
    });

    return {
      published_at: referenceDate,
      total_watched_after,
      downloaded_after,
      extracted_after,
    };
  }

  async getWatchedVideosStatsByDate(publishedDate: Date): Promise<{
    query_date: Date;
    watched_videos_after: number;
    extracted_videos_after: number;
  }> {
    const dateToCompare =
      publishedDate instanceof Date ? publishedDate : new Date(publishedDate);

    const watched_videos_after = await this.instaContentRepository.count({
      where: { isWatched: true, publishDate: MoreThanOrEqual(dateToCompare) },
    });
    const extracted_videos_after = await this.instaContentRepository.count({
      where: {
        isWatched: true,
        isExtracted: true,
        publishDate: MoreThanOrEqual(dateToCompare),
      },
    });

    return {
      query_date: dateToCompare,
      watched_videos_after,
      extracted_videos_after,
    };
  }

  async getMonitoredContentGroupedByUser(
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetMonitoredVideosResponseDto> {
    const { offset = 0, limit = 10, search } = queryDto;

    let countQb = this.instaContentRepository
      .createQueryBuilder('ic')
      .select('COUNT(DISTINCT ic.username)', 'count')
      .where('ic.isMonitored = :isMonitored', { isMonitored: true });
    if (search) {
      countQb = countQb.andWhere('ic.username ILIKE :search', {
        search: `%${search}%`,
      });
    }
    const countResult = await countQb.getRawOne();
    const totalUsernames = parseInt(countResult?.count, 10) || 0;

    let distinctUsernamesQuery = this.instaContentRepository
      .createQueryBuilder('ic')
      .select('DISTINCT ic.username', 'username')
      .where('ic.isMonitored = :isMonitored', { isMonitored: true });

    if (search) {
      distinctUsernamesQuery = distinctUsernamesQuery.andWhere(
        'ic.username ILIKE :searchUsername',
        { searchUsername: `%${search}%` },
      );
    }

    const distinctUsernamesPage = await distinctUsernamesQuery
      .orderBy('username', 'ASC')
      .offset(offset)
      .limit(limit)
      .getRawMany();

    const usernamesForPage = distinctUsernamesPage.map((u) => u.username);

    if (usernamesForPage.length === 0) {
      return { data: [], total: totalUsernames };
    }

    const videosData = await this.instaContentRepository.find({
      select: ['username', 'code', 'isExtracted'],
      where: { isMonitored: true, username: In(usernamesForPage) },
      order: { username: 'ASC', publishDate: 'DESC' },
    });

    const groupedResult: MonitoredVideoGroupDto[] = [];
    let currentUserGroup: MonitoredVideoGroupDto | null = null;
    for (const video of videosData) {
      if (currentUserGroup?.username !== video.username) {
        currentUserGroup = { username: video.username, video_codes: [] };
        groupedResult.push(currentUserGroup);
      }
      currentUserGroup.video_codes.push({
        code: video.code,
        is_extracted: video.isExtracted,
      });
    }
    return { data: groupedResult, total: totalUsernames };
  }

  async getJobDefinitionPublishedDate(jobId: string): Promise<Date> {
    // Renamed from getPublishedDate
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['publishDate'],
    });
    if (!job?.publishDate) {
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no published date.`,
      );
    }
    return job.publishDate;
  }

  async updateJobThreshold(
    id: string,
    dto: UpdateAiJobDto,
  ): Promise<AiJobBasicResponseDto> {
    // Changed param to DTO
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job) {
      throw new NotFoundException(`AiJob with ID ${id} not found.`);
    }
    if (dto.threshold === undefined) {
      throw new BadRequestException(
        'Threshold value must be provided for update.',
      );
    }
    job.threshold = dto.threshold;
    // If other fields from UpdateAiJobDto are present (e.g. model, useGpu), update them too
    if (dto.model !== undefined) job.model = dto.model;
    if (dto.useGpu !== undefined) job.useGpu = dto.useGpu;

    try {
      const savedJob = await this.aiJobRepository.save(job);
      const { runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error) {
      this.logger.error(
        `Failed to update threshold/job ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update job.');
    }
  }

  async getJobThresholdValue(jobId: string): Promise<number> {
    // Renamed from getThreshold
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['threshold'],
    });
    if (!job || typeof job.threshold !== 'number') {
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no threshold.`,
      );
    }
    return job.threshold;
  }

  async getAllActiveJobsThresholds(): Promise<Record<string, number>> {
    // Renamed from getAllThresholds
    const jobs = await this.aiJobRepository.find({
      select: ['id', 'threshold'],
      where: { threshold: Not(IsNull()) }, // And potentially other conditions like job state if 'state' was on AiJob
    });
    return jobs.reduce((acc, job) => {
      if (typeof job.threshold === 'number') {
        acc[job.id] = job.threshold;
      }
      return acc;
    }, {});
  }

  async getAggregatedEstimatedCostForJob(jobId: string): Promise<number> {
    // Renamed from getJobEstimatedCost
    await this.getAiJobDetails(jobId); // Ensures job exists
    const result = await this.aiJobsRunRepository
      .createQueryBuilder('run')
      .select('SUM(run.estimatedCost)', 'totalCost')
      .where('run.jobId = :jobId', { jobId })
      .andWhere('run.estimatedCost IS NOT NULL')
      .getRawOne();
    return parseFloat(result?.totalCost) || 0;
  }

  async getSpecificJobRunEstimatedCost(runId: string): Promise<number> {
    // Renamed from getJobRunEstimatedCost
    const run = await this.aiJobsRunRepository.findOne({
      where: { id: runId },
      select: ['estimatedCost'],
    });
    if (!run || typeof run.estimatedCost !== 'number') {
      throw new NotFoundException(
        `AiJobsRun with ID ${runId} not found or has no estimated cost.`,
      );
    }
    return run.estimatedCost;
  }

  calculateEstimatedCostByComparisons(comparisons: number): number {
    // Renamed and made synchronous
    if (comparisons < 0) {
      throw new BadRequestException(
        'Number of comparisons cannot be negative.',
      );
    }
    return getSscdLambdaExpCost(comparisons);
  }

  async getNewContentStatsRelativeToJobDate(
    jobId: string,
  ): Promise<{ total: number; downloaded: number; extracted: number }> {
    // Renamed from getNewContents
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['publishDate'],
    });
    if (!job?.publishDate) {
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no published date.`,
      );
    }
    const referenceDate = job.publishDate;
    const baseConditions = (
      extraWhere: FindOptionsWhere<InstaContent> = {},
    ) => ({
      where: {
        publishDate: MoreThanOrEqual(referenceDate),
        isWatched: true,
        ...extraWhere,
      },
    });
    const total = await this.instaContentRepository.count(baseConditions());
    const downloaded = await this.instaContentRepository.count(
      baseConditions({ isDownloaded: true }),
    );
    const extracted = await this.instaContentRepository.count(
      baseConditions({ isExtracted: true, isDownloaded: true }),
    );
    return { total, downloaded, extracted };
  }

  async getUsernameOfMonitoredVideoForJob(jobId: string): Promise<string> {
    // Renamed from getMonitoredContentUsername
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['monitoredVideo'],
    });
    if (!job?.monitoredVideo) {
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no monitored video code.`,
      );
    }
    const content = await this.instaContentRepository.findOne({
      where: { code: job.monitoredVideo },
      select: ['username'],
    });
    if (!content?.username) {
      throw new NotFoundException(
        `InstaContent with code ${job.monitoredVideo} (from job ${jobId}) not found or has no username.`,
      );
    }
    return content.username;
  }
}
