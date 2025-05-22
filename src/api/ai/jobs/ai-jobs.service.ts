// src/ai-jobs/ai-jobs.service.ts
import {
  Injectable,
  NotFoundException,
  Logger,
  InternalServerErrorException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  MoreThanOrEqual,
  IsNull,
  Not,
  In,
  FindOptionsWhere,
} from 'typeorm';
// Removed InjectQueue and Queue as we are refactoring the original service's direct execution logic
// import { InjectQueue } from '@nestjs/bull';
// import { Queue } from 'bull';

import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { getSscdLambdaExpCost } from '../../../aws/utils';
import { MODELS } from '../../../models/models';
import { sleep } from '../../../utils';

import { AiJob } from '../../../entities/ai-jobs.entity';
import { AiJobsRun } from '../../../entities/ai-jobs-run.entity';
import { InstaContent } from '../../../entities/content.entity';
import { AiError } from '../../../entities/ai-errors.entity';

import {
  GetAiJobsQueryDto,
  GetAiJobsResponseDto,
  UpdateAiJobDto,
  QueueAiJobDto, // This is the input for startJobWorkflow
  MonitoredVideoGroupDto, // Ensure this is defined in ai-jobs.dto.ts
  GetMonitoredVideosResponseDto, // Ensure this is defined in ai-jobs.dto.ts
  AiJobBasicResponseDto,
} from './dto/ai-jobs.dto';
import {
  AiJobsRunBasicResponseDto,
  GetAiJobRunsResponseDto,
} from './dto/ai-jobs-run.dto';

// Define necessary constants
const AI_JOB_RUN_SQS_BATCH_SIZE = 1000; // From your original file
const AI_JOB_RUN_DB_PAGE_LIMIT = 1000; // From merged AiJobRunnerService logic
const SQS_RETRY_COUNT = 5; // From merged AiJobRunnerService logic
const SQS_RETRY_DELAY = 5000; // ms, From merged AiJobRunnerService logic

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
    // @InjectQueue('aiJobsQueue') private readonly aiJobsQueue: Queue, // Removed as per current goal
    private readonly configService: ConfigService,
    private readonly awsSqsService: AwsSqsService,
  ) {
    this.debug = this.configService.get<boolean>('DEBUG') ?? false;
    this.logger.log('AiJobsService (Direct Translation) instantiated.');
  }

  // This was original postAiJob, used by startJobWorkflow
  private async internalCreateNewAiJob(dto: QueueAiJobDto): Promise<AiJob> {
    const { monitoredVideo, model, useGpu, threshold } = dto;

    if (!MODELS?.includes(model.toUpperCase())) {
      throw new BadRequestException(`Invalid model: ${model}`);
    }

    // Check if job already exists
    const existingJob = await this.aiJobRepository.findOne({
      where: { monitoredVideo, model, useGpu: useGpu ?? false },
    });
    if (existingJob) {
      // The original postAiJob threw ConflictException.
      // For startJobWorkflow, we might want to use the existing job or update it.
      // For now, adhering to original postAiJob's intent of creating *new* or failing.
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
    };
    const aiJob = this.aiJobRepository.create(newJobPayload);
    return this.aiJobRepository.save(aiJob);
  }

  // This is the public method called by controller, like original startJob
  async startJobWorkflow(dto: QueueAiJobDto): Promise<{
    aiJob: AiJobBasicResponseDto;
    aiJobRun: AiJobsRunBasicResponseDto;
  }> {
    const aiJobEntity = await this.internalCreateNewAiJob(dto);
    const aiJobRunEntity = await this.executeJobRunLogic(aiJobEntity.id); // This is the refactored runJob

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { runs: _jobRuns, ...jobDetails } = aiJobEntity;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { aiJob: _runAiJob, ...runDetails } = aiJobRunEntity;

    return {
      aiJob: jobDetails as AiJobBasicResponseDto,
      aiJobRun: runDetails as AiJobsRunBasicResponseDto,
    };
  }

  // This is the core logic for an execution, previously named runJob in original service
  private async executeJobRunLogic(jobId: string): Promise<AiJobsRun> {
    if (
      !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
        jobId,
      )
    ) {
      throw new BadRequestException(`Invalid UUID for jobId: ${jobId}`);
    }

    const aiJob = await this.aiJobRepository.findOneBy({ id: jobId });
    if (!aiJob) {
      throw new NotFoundException(`AiJob with ID ${jobId} not found.`);
    }

    const lastAiJobRun = await this.getLastAiJobRunForJob(jobId);
    let comparisonsToProcess = 0;
    let dateToCompareFrom = aiJob.publishDate;

    if (lastAiJobRun) {
      // Original logic for comparisonsToProcess if lastAiJobRun existed:
      // comparisonsToProcess = lastAiJobRun.comparisonsToProcess;
      // This is problematic as it might re-process the same amount.
      // It's better to calculate based on new content since the last run's *actual* progress.
      this.logger.debug(
        `Last run found (ID: ${lastAiJobRun.id}). Determining new videos since ${lastAiJobRun.lastPublishedDate || aiJob.publishDate}.`,
      );
      dateToCompareFrom = lastAiJobRun.lastPublishedDate || aiJob.publishDate; // Use the last processed date of the previous run
      const watchedVideosStats =
        await this.getWatchedVideosStatsByDate(dateToCompareFrom);
      comparisonsToProcess = watchedVideosStats.watched_videos_after;
    } else {
      const watchedVideosStats = await this.getWatchedVideosStatsByDate(
        aiJob.publishDate,
      );
      comparisonsToProcess = watchedVideosStats.watched_videos_after;
    }

    if (comparisonsToProcess === 0) {
      this.logger.log(
        `No new videos to process for job ${jobId} since ${dateToCompareFrom.toISOString()}.`,
      );
      const noNewContentRunData: Partial<AiJobsRun> = {
        jobId: jobId,
        aiJob: aiJob,
        comparisonsToProcess: 0,
        comparisonsProcessed: 0,
        state: 'COMPLETED_NO_NEW_CONTENT',
        startedAt: new Date(),
        finishedAt: new Date(),
        lastPublishedDate: dateToCompareFrom,
      };
      const runRecord = this.aiJobsRunRepository.create(noNewContentRunData);
      return this.aiJobsRunRepository.save(runRecord);
    }

    const newRunData: Partial<AiJobsRun> = {
      jobId: jobId,
      aiJob: aiJob,
      comparisonsToProcess: comparisonsToProcess,
      state: 'STARTING',
      estimatedCost: getSscdLambdaExpCost(comparisonsToProcess),
      startedAt: new Date(),
    };
    let currentRun = this.aiJobsRunRepository.create(newRunData);
    currentRun = await this.aiJobsRunRepository.save(currentRun);
    this.logger.log(
      `Created AiJobsRun ${currentRun.id} for AiJob ${jobId} with state STARTING.`,
    );

    try {
      // Original service awaited processRunJob. We'll do the same.
      const dispatchResult = await this.processAndDispatchRunBatches(
        currentRun,
        aiJob,
        dateToCompareFrom,
        // comparisonsToProcess here is the *initial* estimate for this run
      );

      currentRun.comparisonsProcessed = dispatchResult.dispatchedCount;
      currentRun.comparisonsFailed =
        dispatchResult.totalVideosFoundInRun - dispatchResult.dispatchedCount;
      currentRun.lastVideoCode = dispatchResult.lastProcessedCode;
      currentRun.lastPublishedDate = dispatchResult.lastProcessedDate;
      currentRun.finishedAt = new Date();

      if (
        dispatchResult.dispatchedCount ===
          dispatchResult.totalVideosFoundInRun &&
        dispatchResult.totalVideosFoundInRun > 0
      ) {
        currentRun.state = 'COMPLETED_DISPATCH';
      } else if (dispatchResult.totalVideosFoundInRun > 0) {
        // Some found, but not all dispatched, or dispatch errors
        currentRun.state = 'PARTIAL_DISPATCH_ERROR';
      } else if (
        comparisonsToProcess > 0 &&
        dispatchResult.totalVideosFoundInRun === 0
      ) {
        // Expected videos, but found none in generator
        currentRun.state = 'ERROR_NO_VIDEOS_FOUND_UNEXPECTEDLY';
      } else {
        // No videos were expected (comparisonsToProcess was 0 but we created a run), or none found and none expected
        currentRun.state = 'COMPLETED_NO_VIDEOS_PROCESSED';
      }
    } catch (processingError: any) {
      this.logger.error(
        `Error during SQS dispatch for run ${currentRun.id}: ${processingError.message}`,
        processingError.stack,
      );
      currentRun.state = 'FAILED';
      currentRun.finishedAt = new Date();
      await this.recordErrorForRun(
        currentRun.id,
        jobId,
        'PROCESS_AND_DISPATCH_EXCEPTION',
        processingError.message,
      );
    }

    return this.aiJobsRunRepository.save(currentRun);
  }

  // This was processRunJob in the original service
  private async processAndDispatchRunBatches(
    currentRun: AiJobsRun,
    aiJob: AiJob,
    thresholdDate: Date,
    // expectedVideosThisRun: number, // This parameter is removed as totalVideosFoundInGenerator is calculated inside
  ): Promise<{
    totalVideosFoundInRun: number;
    dispatchedCount: number;
    lastProcessedDate: Date | null;
    lastProcessedCode: string | null;
  }> {
    let dispatchedCount = 0;
    let totalVideosFoundInRun = 0; // Renamed from totalVideosFoundInGenerator
    let latestDateProcessedInThisRun: Date | null = thresholdDate;
    let latestCodeProcessedInThisRun: string | null = null;

    this.logger.debug(
      `Run ${currentRun.id}: Starting video fetch from ${thresholdDate.toISOString()} for job ${aiJob.id}`,
    );

    let sqsBatch: string[] = [];
    for await (const page of this.fetchInstaContentForRun(thresholdDate)) {
      const { codes: videoCodesInPage, lastPublishDateInPage } = page;
      if (videoCodesInPage.length === 0) continue;

      totalVideosFoundInRun += videoCodesInPage.length;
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
          await this.dispatchSqsBatch(sqsBatch, aiJob, currentRun);
          dispatchedCount += sqsBatch.length;
          latestCodeProcessedInThisRun = code;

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
      await this.dispatchSqsBatch(sqsBatch, aiJob, currentRun);
      dispatchedCount += sqsBatch.length;
      latestCodeProcessedInThisRun = sqsBatch[sqsBatch.length - 1];
    }

    this.logger.log(
      `Run ${currentRun.id}: Found ${totalVideosFoundInRun} videos in total, dispatched ${dispatchedCount} videos.`,
    );

    return {
      totalVideosFoundInRun,
      dispatchedCount,
      lastProcessedDate: latestDateProcessedInThisRun,
      lastProcessedCode: latestCodeProcessedInThisRun,
    };
  }

  // Helper to fetch InstaContent in batches
  private async *fetchInstaContentForRun(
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
            publishDate: MoreThanOrEqual(safeThresholdDate),
            // isExtracted: true, // This was in AiJobRunnerService, but not in original AiJobsService.processRunJob
            // Add it back if necessary for your logic.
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
      } catch (error: any) {
        this.logger.error(
          `Error in fetchInstaContentForRun: ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          `Error in fetchInstaContentForRun: ${error.message}`,
        );
      }
    }
  }

  // Helper to dispatch batch to SQS
  private async dispatchSqsBatch(
    batch: string[],
    job: AiJob,
    currentRun: AiJobsRun,
  ): Promise<void> {
    const messagePayload = this.buildSqsPayload(
      job.id,
      currentRun.id,
      job.monitoredVideo,
      batch,
      job.model,
    );
    let attempt = 0;
    while (attempt < SQS_RETRY_COUNT) {
      try {
        await this.awsSqsService.sendMessage(messagePayload); // Assumes sendMessage uses pre-configured queue or takes URL
        if (this.debug) {
          this.logger.debug(
            `SQS Batch of ${batch.length} dispatched for job ${job.id}, run ${currentRun.id}`,
          );
        }
        return;
      } catch (error: any) {
        attempt++;
        this.logger.error(
          `Attempt ${attempt} to dispatch SQS batch for job ${job.id}, run ${currentRun.id} failed: ${error.message}`,
        );
        if (attempt < SQS_RETRY_COUNT) {
          await sleep(SQS_RETRY_DELAY);
        } else {
          const errMsg = `Failed to dispatch SQS batch for job ${job.id}, run ${currentRun.id} after ${SQS_RETRY_COUNT} attempts: ${error.message}`;
          await this.recordErrorForRun(
            currentRun.id,
            job.id,
            batch.join(','),
            errMsg,
          );
          throw new InternalServerErrorException(errMsg);
        }
      }
    }
  }

  // Helper to build SQS message payload
  private buildSqsPayload(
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

  // Helper to record errors for a specific run
  private async recordErrorForRun(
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
        errorMessage: errorMessageText, // Matched to AiError entity
      };
      const errorRecord = this.aiErrorRepository.create(errorToSave);
      await this.aiErrorRepository.save(errorRecord);
    } catch (dbError: any) {
      this.logger.error(
        `Failed to record error in ai_errors for run ${runId}, job ${jobId}: ${dbError.message}`,
        dbError.stack,
      );
    }
  }

  // --- Original CRUD methods from AiJobsService (adapted) ---
  async getAiJobs(queryDto: GetAiJobsQueryDto): Promise<GetAiJobsResponseDto> {
    const { offset = 0, limit = 10, search } = queryDto;
    const qb = this.aiJobRepository.createQueryBuilder('ai_job');
    if (search) {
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
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { runs: _runs, ...jobDetails } = job;
        return jobDetails as AiJobBasicResponseDto;
      });
      return { data: responseData, total };
    } catch (error: any) {
      this.logger.error(
        `Error fetching AI jobs: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve AI jobs.');
    }
  }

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

  async getAiJobDetails(id: string): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job) throw new NotFoundException(`AiJob with ID ${id} not found`);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { runs: _runs, ...jobDetails } = job;
    return jobDetails as AiJobBasicResponseDto;
  }

  async getAiJobsByMonitoredVideoCode(
    code: string,
  ): Promise<AiJobBasicResponseDto[]> {
    const jobs = await this.aiJobRepository.find({
      where: { monitoredVideo: code },
    });
    return jobs.map((job) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { runs: _runs, ...jobDetails } = job;
      return jobDetails as AiJobBasicResponseDto;
    });
  }

  async updateAiJobDefinition(
    id: string,
    dto: UpdateAiJobDto,
  ): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.preload({ id, ...dto });
    if (!job)
      throw new NotFoundException(`AiJob with ID ${id} not found for update.`);
    try {
      const savedJob = await this.aiJobRepository.save(job);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { runs: _runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error: any) {
      this.logger.error(
        `Error updating AiJob definition ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to update AiJob definition.',
      );
    }
  }

  // Assuming PatchAiJobDto is similar to UpdateAiJobDto or a more specific partial DTO
  async patchAiJobDefinition(
    id: string,
    dto: Partial<UpdateAiJobDto>,
  ): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job)
      throw new NotFoundException(`AiJob with ID ${id} not found for patch.`);
    this.aiJobRepository.merge(job, dto);
    try {
      const savedJob = await this.aiJobRepository.save(job);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { runs: _runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error: any) {
      this.logger.error(
        `Error patching AiJob definition ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to patch AiJob definition.',
      );
    }
  }

  async deleteAiJob(id: string): Promise<void> {
    const result = await this.aiJobRepository.delete(id);
    if (result.affected === 0)
      throw new NotFoundException(
        `AiJob with ID ${id} not found for deletion.`,
      );
  }

  async getLastAiJobRunForJob(jobId: string): Promise<AiJobsRun | null> {
    return this.aiJobsRunRepository.findOne({
      where: { jobId },
      order: { createdAt: 'DESC' },
    });
  }

  async getAllRunsForJob(
    jobId: string,
    queryDto: GetAiJobsQueryDto,
  ): Promise<GetAiJobRunsResponseDto> {
    await this.getAiJobDetails(jobId);
    const { offset = 0, limit = 10 } = queryDto;
    const [data, totalInJob] = await this.aiJobsRunRepository.findAndCount({
      where: { jobId },
      order: { createdAt: 'DESC' },
      skip: offset,
      take: limit,
    });
    const responseData = data.map((run) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { aiJob: _aiJob, ...runDetails } = run;
      return runDetails as AiJobsRunBasicResponseDto;
    });
    return { data: responseData, totalInJob };
  }

  async getSpecificAiJobRun(
    jobId: string,
    runId: string,
  ): Promise<AiJobsRunBasicResponseDto> {
    const run = await this.aiJobsRunRepository.findOne({
      where: { id: runId, jobId },
    });
    if (!run)
      throw new NotFoundException(
        `AiJobsRun with ID ${runId} for job ${jobId} not found.`,
      );
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { aiJob: _aiJob, ...runDetails } = run;
    return runDetails as AiJobsRunBasicResponseDto;
  }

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
    if (!monitoredContent?.publishDate)
      throw new NotFoundException(
        `Monitored InstaContent with code ${shortcode} not found or has no publish date.`,
      );

    const referenceDate = monitoredContent.publishDate;
    const whereClause: FindOptionsWhere<InstaContent> = {
      isWatched: true,
      publishDate: MoreThanOrEqual(referenceDate),
    };

    const total_watched_after = await this.instaContentRepository.count({
      where: whereClause,
    });
    const downloaded_after = await this.instaContentRepository.count({
      where: { ...whereClause, isDownloaded: true },
    });
    const extracted_after = await this.instaContentRepository.count({
      where: { ...whereClause, isDownloaded: true, isExtracted: true },
    });

    return {
      published_at: referenceDate,
      total_watched_after,
      downloaded_after,
      extracted_after,
    };
  }

  async getWatchedVideosStatsByDate(publishedDateInput: Date): Promise<{
    query_date: Date;
    watched_videos_after: number;
    extracted_videos_after: number;
  }> {
    const dateToCompare =
      publishedDateInput instanceof Date
        ? publishedDateInput
        : new Date(publishedDateInput);
    const whereClause: FindOptionsWhere<InstaContent> = {
      isWatched: true,
      publishDate: MoreThanOrEqual(dateToCompare),
    };

    const watched_videos_after = await this.instaContentRepository.count({
      where: whereClause,
    });
    const extracted_videos_after = await this.instaContentRepository.count({
      where: { ...whereClause, isExtracted: true },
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

    // Base conditions for selecting usernames
    const distinctUsernamesQb = this.instaContentRepository
      .createQueryBuilder('ic')
      .select('DISTINCT ic.username', 'username')
      .where('ic.isMonitored = :isMonitored', { isMonitored: true });

    if (search) {
      distinctUsernamesQb.andWhere('ic.username ILIKE :search', {
        search: `%${search}%`,
      });
    }

    // Get total count of distinct usernames matching the search criteria
    const totalUsernames = await distinctUsernamesQb.getCount();

    if (totalUsernames === 0) {
      return { data: [], total: 0 };
    }

    // Get the usernames for the current page
    const pagedUsernamesResult = await distinctUsernamesQb
      .orderBy('username', 'ASC')
      .offset(offset)
      .limit(limit)
      .getRawMany();

    const usernamesForPage = pagedUsernamesResult.map((u) => u.username);

    if (usernamesForPage.length === 0) {
      // This case should ideally not be hit if totalUsernames > 0 and offset/limit are valid,
      // but it's a good safeguard.
      return { data: [], total: totalUsernames };
    }

    // Fetch all monitored videos for those specific usernames on the current page
    const videosData = await this.instaContentRepository.find({
      select: ['username', 'code', 'isExtracted'],
      where: {
        isMonitored: true,
        username: In(usernamesForPage), // Use In() operator with the array of usernames
      },
      order: { username: 'ASC', createdAt: 'DESC' }, // Assuming createdAt for ordering posts
    });

    const groupedResult: MonitoredVideoGroupDto[] = [];
    let currentUserGroup: MonitoredVideoGroupDto | null = null;
    for (const video of videosData) {
      if (currentUserGroup?.username !== video.username) {
        currentUserGroup = { username: video.username, video_codes: [] };
        groupedResult.push(currentUserGroup);
      }
      // Ensure your MonitoredVideoCodeDetailsDto matches this structure
      currentUserGroup.video_codes.push({
        code: video.code,
        is_extracted: video.isExtracted,
      });
    }
    return { data: groupedResult, total: totalUsernames };
  }

  async getJobDefinitionPublishedDate(jobId: string): Promise<Date> {
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['publishDate'],
    });
    if (!job?.publishDate)
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no published date.`,
      );
    return job.publishDate;
  }

  async updateJobThreshold(
    id: string,
    dto: UpdateAiJobDto,
  ): Promise<AiJobBasicResponseDto> {
    const job = await this.aiJobRepository.findOneBy({ id });
    if (!job) throw new NotFoundException(`AiJob with ID ${id} not found.`);
    if (
      dto.threshold === undefined &&
      dto.model === undefined &&
      dto.useGpu === undefined
    ) {
      throw new BadRequestException(
        'At least one field (threshold, model, useGpu) must be provided for update.',
      );
    }
    if (dto.threshold !== undefined) job.threshold = dto.threshold;
    if (dto.model !== undefined) job.model = dto.model;
    if (dto.useGpu !== undefined) job.useGpu = dto.useGpu;
    try {
      const savedJob = await this.aiJobRepository.save(job);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { runs: _runs, ...jobDetails } = savedJob;
      return jobDetails as AiJobBasicResponseDto;
    } catch (error: any) {
      this.logger.error(
        `Failed to update job ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update job.');
    }
  }

  async getJobThresholdValue(jobId: string): Promise<number> {
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['threshold'],
    });
    if (!job || typeof job.threshold !== 'number')
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no threshold.`,
      );
    return job.threshold;
  }

  async getAllActiveJobsThresholds(): Promise<Record<string, number>> {
    const jobs = await this.aiJobRepository.find({
      select: ['id', 'threshold'],
      where: { threshold: Not(IsNull()) }, // Add other 'active' criteria if AiJob has a state
    });
    return jobs.reduce((acc, job) => {
      if (typeof job.threshold === 'number') {
        acc[job.id] = job.threshold;
      }
      return acc;
    }, {});
  }

  async getAggregatedEstimatedCostForJob(jobId: string): Promise<number> {
    await this.getAiJobDetails(jobId);
    const result = await this.aiJobsRunRepository
      .createQueryBuilder('run')
      .select('SUM(run.estimatedCost)', 'totalCost')
      .where('run.jobId = :jobId', { jobId })
      .andWhere('run.estimatedCost IS NOT NULL')
      .getRawOne();
    return parseFloat(result?.totalCost) || 0;
  }

  async getSpecificJobRunEstimatedCost(runId: string): Promise<number> {
    const run = await this.aiJobsRunRepository.findOne({
      where: { id: runId },
      select: ['estimatedCost'],
    });
    if (!run || typeof run.estimatedCost !== 'number')
      throw new NotFoundException(
        `AiJobsRun with ID ${runId} not found or has no estimated cost.`,
      );
    return run.estimatedCost;
  }

  calculateEstimatedCostByComparisons(comparisons: number): number {
    if (comparisons < 0)
      throw new BadRequestException(
        'Number of comparisons cannot be negative.',
      );
    return getSscdLambdaExpCost(comparisons);
  }

  async getNewContentStatsRelativeToJobDate(
    jobId: string,
  ): Promise<{ total: number; downloaded: number; extracted: number }> {
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['publishDate'],
    });
    if (!job?.publishDate)
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no published date.`,
      );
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
    const job = await this.aiJobRepository.findOne({
      where: { id: jobId },
      select: ['monitoredVideo'],
    });
    if (!job?.monitoredVideo)
      throw new NotFoundException(
        `AiJob with ID ${jobId} not found or has no monitored video code.`,
      );
    const content = await this.instaContentRepository.findOne({
      where: { code: job.monitoredVideo },
      select: ['username'],
    });
    if (!content?.username)
      throw new NotFoundException(
        `InstaContent with code ${job.monitoredVideo} (from job ${jobId}) not found or has no username.`,
      );
    return content.username;
  }
}
