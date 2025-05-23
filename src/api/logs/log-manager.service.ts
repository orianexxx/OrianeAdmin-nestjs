import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { MetricsService } from '../../tasks/engagement/metrics/metrics.service';

@Injectable()
export class JobManagerService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly metricsService: MetricsService,
  ) {}

  async createLog(
    logType: string,
    targetUsername: string,
    environment: string,
  ): Promise<number> {
    const { data, error } = await this.supabase
      .getClient()
      .from('logs')
      .insert({
        log_type: logType,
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
        `Failed to create log: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data.id;
  }

  async updateLogStatus(
    logId: number,
    status: string,
    logMessage?: string,
    errorMessage?: string,
    metrics?: Record<string, number>,
  ) {
    const { data: currentLog, error: fetchError } = await this.supabase
      .getClient()
      .from('logs')
      .select('log')
      .eq('id', logId)
      .single();

    if (fetchError) throw fetchError;

    const updatedLog = [
      ...(currentLog.log || []),
      `[${new Date().toISOString()}] ${logMessage}`,
    ];

    const { error: updateError } = await this.supabase
      .getClient()
      .from('logs')
      .update({
        status,
        completed_at: ['COMPLETED', 'FAILED'].includes(status)
          ? new Date().toISOString()
          : null,
        log: updatedLog,
        error: errorMessage,
        metrics,
      })
      .eq('id', logId);

    if (updateError) throw updateError;

    this.metricsService.emitMetric(`Log${status}`, 1);
  }

  async addInfoLog(logId: number, message: string) {
    const { data: currentLog, error: fetchError } = await this.supabase
      .getClient()
      .from('logs')
      .select('log')
      .eq('id', logId)
      .single();

    if (fetchError) throw fetchError;

    const updatedLog = [
      ...(currentLog.log || []),
      `[${new Date().toISOString()}] ${message}`,
    ];

    const { error: updateError } = await this.supabase
      .getClient()
      .from('logs')
      .update({ log: updatedLog })
      .eq('id', logId);

    if (updateError) throw updateError;
  }

  async stopLog(logId: number): Promise<void> {
    await this.updateLogStatus(logId, 'STOPPED', 'Job stopped manually');
  }
}
