import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { AiJobsService } from './ai-jobs.service';

@Processor('aiJobsQueue')
export class AiJobsProcessor {
  constructor(private readonly aiJobsService: AiJobsService) {}

  @Process('run-job')
  async handleRunJob(job: Job<{ jobId: string }>) {
    console.log(`Processing job with ID: ${job.data.jobId}`);
    return await this.aiJobsService.runJob(job.data.jobId);
  }
}
