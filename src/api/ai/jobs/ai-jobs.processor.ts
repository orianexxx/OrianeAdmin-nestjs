// src/ai-jobs/ai-jobs.processor.ts
import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { AiJobsService } from './ai-jobs.service'; // Now injects the main AiJobsService
import { Logger } from '@nestjs/common';

const CONCURRENCY = 4; // As defined in your original file

@Processor('aiJobsQueue') // Name of the queue this processor listens to
export class AiJobsProcessor {
  // It's better for the processor to have its own Logger instance
  private readonly logger = new Logger(AiJobsProcessor.name);

  constructor(
    // Inject the consolidated AiJobsService
    private readonly aiJobsService: AiJobsService,
  ) {}

  @Process({ name: 'run-job', concurrency: CONCURRENCY })
  async handleRunJob(
    job: Job<{ monitoredVideo: string; model: string }>, // Expected data in the job payload
  ): Promise<void> {
    // Or you can return the result of runJob if useful for Bull
    const { monitoredVideo, model } = job.data;

    this.logger.debug(
      `[Bull Job ID: ${job.id}] Starting processing (via AiJobsService) for monitoredVideo: ${monitoredVideo}, model: ${model}`,
    );

    try {
      // Call the runJob method of the consolidated AiJobsService
      // This method will now contain the detailed execution logic
      const result = await this.aiJobsService.runJob(monitoredVideo, model);

      this.logger.debug(
        `[Bull Job ID: ${job.id}] Finished processing for monitoredVideo: ${monitoredVideo}. ` +
          `Job Entity ID: ${result.jobId}, Run ID: ${result.runId}, Videos Found: ${result.totalVideosFound}, Videos Dispatched: ${result.videosDispatched}`,
      );
      // You can optionally return 'result' if Bull needs to store it or for job events.
      // return result;
    } catch (error) {
      this.logger.error(
        `[Bull Job ID: ${job.id}] Error processing job for monitoredVideo: ${monitoredVideo}, model: ${model}. Error: ${error.message}`,
        error.stack,
      );
      // It's important to re-throw the error so Bull can handle it
      // (e.g., retry based on configuration or mark the job as failed).
      throw error;
    }
  }
}
