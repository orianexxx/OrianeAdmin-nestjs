import { Job } from 'bull';
import { Process, Processor } from '@nestjs/bull';
import { AiJobsService } from './ai-jobs.service';

const CONCURRENCY = 12;

@Processor('aiJobsQueue')
export class AiJobsProcessor {
  constructor(private readonly aiJobsService: AiJobsService) {}

  @Process({ name: 'run-job', concurrency: CONCURRENCY })
  async handleRunJob(job: Job<{ jobId: string }>): Promise<void> {
    console.log(`Processing job with ID: ${job.data.jobId}`);
    await this.aiJobsService.runJobInParallel(job.data.jobId);
    console.log(`Finished processing job ${job.data.jobId}`);
  }
}
