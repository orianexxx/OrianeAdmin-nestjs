import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { AiJobRunnerService } from './ai-jobs.runjob';

const CONCURRENCY = 4;

@Processor('aiJobsQueue')
export class AiJobsProcessor {
  constructor(private readonly aiJobRunnerService: AiJobRunnerService) {}

  @Process({ name: 'run-job', concurrency: CONCURRENCY })
  async handleRunJob(
    job: Job<{ monitoredVideo: string; model: string }>,
  ): Promise<void> {
    const { monitoredVideo, model } = job.data;
    this.aiJobRunnerService.logger.debug(
      `Processing job for monitoredVideo: ${monitoredVideo} and model: ${model}`,
    );
    // Run the job in the background; all processing, batching, and SQS dispatch
    // are handled by the service.
    await this.aiJobRunnerService.runJob(monitoredVideo, model);
    this.aiJobRunnerService.logger.debug(
      `Finished processing job for monitoredVideo: ${monitoredVideo}`,
    );
  }
}
