import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { MetricsService } from 'src/tasks/metrics/metrics.service';

@Injectable()
export class JobManagerService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly metricsService: MetricsService,
  ) {}

  async createJob(
    jobType: string,
    targetUsername: string,
    environment: string,
  ): Promise<number> {
    const { data, error } = await this.supabase
      .getClient()
      .from('jobs')
      .insert({
        job_type: jobType,
        status: 'RUNNING',
        started_at: new Date().toISOString(),
        target_username: targetUsername,
        environment,
        log: [],
      })
      .select('id')
      .single();

    if (error) {
      throw new HttpException(
        `Failed to create job: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data.id;
  }

  async updateJobStatus(
    jobId: number,
    status: string,
    logMessage?: string,
    errorMessage?: string,
    metrics?: Record<string, number>,
  ) {
    const { data: currentJob, error: fetchError } = await this.supabase
      .getClient()
      .from('jobs')
      .select('log')
      .eq('id', jobId)
      .single();

    if (fetchError) throw fetchError;

    const updatedLog = [
      ...(currentJob.log || []),
      `[${new Date().toISOString()}] ${logMessage}`,
    ];

    const { error: updateError } = await this.supabase
      .getClient()
      .from('jobs')
      .update({
        status,
        completed_at: ['COMPLETED', 'FAILED'].includes(status)
          ? new Date().toISOString()
          : null,
        log: updatedLog,
        error: errorMessage,
        metrics,
      })
      .eq('id', jobId);

    if (updateError) throw updateError;

    this.metricsService.emitMetric(`Job${status}`, 1);
  }

  async addJobLog(jobId: number, message: string) {
    const { data: currentJob, error: fetchError } = await this.supabase
      .getClient()
      .from('jobs')
      .select('log')
      .eq('id', jobId)
      .single();

    if (fetchError) throw fetchError;

    const updatedLog = [
      ...(currentJob.log || []),
      `[${new Date().toISOString()}] ${message}`,
    ];

    const { error: updateError } = await this.supabase
      .getClient()
      .from('jobs')
      .update({ log: updatedLog })
      .eq('id', jobId);

    if (updateError) throw updateError;
  }

  async stopJob(jobId: number): Promise<void> {
    await this.updateJobStatus(jobId, 'STOPPED', 'Job stopped manually');
  }
}
