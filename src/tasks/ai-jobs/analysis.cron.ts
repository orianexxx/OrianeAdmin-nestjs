import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_REPEATS_TO_FINISH = 10; // cycles of stagnant progress to mark as finished (for running jobs)
const MAX_REPEATS_TO_RUN = 3; // cycles of consistent progress changes after finishing, to trigger a restart

// Track both stagnant (for running jobs) and changed progress (for already finished jobs)
interface JobProgressEntry {
  processed: number;
  total: number;
  repeats: number; // for running jobs
  changedRepeats: number; // for finished jobs
}

@Injectable()
export class AiJobsAnalysisStateCron {
  private readonly logger = new Logger(AiJobsAnalysisStateCron.name);
  // In-memory storage mapping job ids to an array of progress entries
  private jobProgress: Map<string, JobProgressEntry[]> = new Map();

  constructor(private readonly db: SupabaseService) {}

  @Cron(CronExpression.EVERY_10_SECONDS)
  async analyzeJobsProgress() {
    const supabase = this.db.getClient();

    // Get all jobs
    const { data: jobs, error: jobsError } = await supabase
      .from('ai_jobs')
      .select('id, state, monitored_video, published_date');

    if (jobsError) {
      this.logger.error(`Error fetching jobs: ${jobsError.message}`);
      return;
    }

    if (!jobs || jobs.length === 0) return;

    for (const job of jobs) {
      try {
        // Get current progress from RPC calls.
        const currentProgress = await this.getCurrentProgress(job.id);
        if (!currentProgress) continue;

        // Initialize progress history if needed.
        if (!this.jobProgress.has(job.id)) {
          this.jobProgress.set(job.id, []);
        }
        const progressHistory = this.jobProgress.get(job.id);
        const lastProgress =
          progressHistory.length > 0
            ? progressHistory[progressHistory.length - 1]
            : null;

        if (job.state === 'FINISHED') {
          // In finished state, detect changes in progress.
          currentProgress.changedRepeats = this.calculateChangedRepeats(
            lastProgress,
            currentProgress,
          );
          // Also carry forward the old 'repeats' (unused for FINISHED jobs).
          currentProgress.repeats = lastProgress ? lastProgress.repeats : 0;

          // If there are enough consistent changes and still more work to process, restart the job.
          if (
            currentProgress.changedRepeats >= MAX_REPEATS_TO_RUN &&
            currentProgress.total > currentProgress.processed
          ) {
            await this.restartJob(job.id);
            this.jobProgress.delete(job.id);
            continue; // Skip further processing for this job this cycle.
          }
        } else {
          // For non-finished jobs, update the stagnant repeats counter.
          if (
            lastProgress &&
            lastProgress.processed === currentProgress.processed &&
            lastProgress.total === currentProgress.total
          ) {
            currentProgress.repeats = lastProgress.repeats + 1;
          } else {
            currentProgress.repeats = 0;
          }
          // Reset the changedRepeats counter.
          currentProgress.changedRepeats = 0;
        }

        // Save current progress and trim history if needed.
        progressHistory.push(currentProgress);
        if (progressHistory.length > MAX_REPEATS_TO_FINISH) {
          progressHistory.shift();
        }

        // Update the job state based on the current progress and previous state.
        await this.updateJobState(job.id, job.state, currentProgress);
      } catch (error) {
        this.logger.error(`Error processing job ${job.id}: ${error}`);
      }
    }

    this.cleanupCompletedJobs();
  }

  // Increment changedRepeats if progress changed, otherwise preserve the value.
  private calculateChangedRepeats(
    last: JobProgressEntry | null,
    current: {
      processed: number;
      total: number;
      repeats?: number;
      changedRepeats?: number;
    },
  ): number {
    if (!last) return 0;
    if (last.processed !== current.processed || last.total !== current.total) {
      return last.changedRepeats + 1;
    }
    // No new change—keep the finished state.
    return last.changedRepeats;
  }

  // Wrap RPC call with retry mechanism.
  private async rpcWithRetry(
    rpcName: string,
    params: any,
    retries: number = 3,
    delayMs: number = 1000,
  ) {
    let lastError;
    for (let attempt = 0; attempt < retries; attempt++) {
      const result = await this.db.getClient().rpc(rpcName, params);
      if (!result.error) {
        return result;
      }
      lastError = result.error;
      this.logger.warn(
        `RPC ${rpcName} failed on attempt ${attempt + 1}: ${result.error.message}`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    throw new Error(
      `RPC ${rpcName} failed after ${retries} attempts: ${lastError.message}`,
    );
  }

  // Retrieve current progress (total content count and analyzed count) from Supabase.
  private async getCurrentProgress(jobId: string): Promise<{
    total: number;
    processed: number;
    repeats: number;
    changedRepeats: number;
  } | null> {
    try {
      const supabase = this.db.getClient();
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, published_date')
        .eq('id', jobId)
        .single();

      if (jobError) {
        throw new Error(`Error fetching job data: ${jobError.message}`);
      }

      const totalResult = await this.rpcWithRetry('get_total_content_count', {
        p_date: jobData.published_date,
      });
      const analyzedResult = await this.rpcWithRetry('get_analyzed_count', {
        p_job_id: jobId,
      });

      const total = totalResult.data?.[0]?.total || 0;
      const processed = analyzedResult.data?.[0]?.analyzed || 0;

      return {
        total,
        processed,
        repeats: 0,
        changedRepeats: 0,
      };
    } catch (error) {
      this.logger.error(`Error getting progress for job ${jobId}: ${error}`);
      return null;
    }
  }

  // Restart job by updating its state back to RUNNING.
  private async restartJob(jobId: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error: updateError } = await supabase
      .from('ai_jobs')
      .update({ state: 'RUNNING' })
      .eq('id', jobId);

    if (updateError) {
      this.logger.error(
        `Error restarting job ${jobId}: ${updateError.message}`,
      );
      return;
    }
    this.jobProgress.delete(jobId);
  }

  // Update the job state. For jobs already FINISHED, the state is preserved.
  private async updateJobState(
    jobId: string,
    currentDbState: string,
    currentProgress: {
      total: number;
      processed: number;
      repeats: number;
      changedRepeats: number;
    },
  ): Promise<void> {
    const supabase = this.db.getClient();
    const { data: job, error: jobError } = await supabase
      .from('ai_jobs')
      .select('state, start_dates, end_dates')
      .eq('id', jobId)
      .single();

    if (jobError) {
      this.logger.error(
        `Error fetching job state for job ${jobId}: ${jobError.message}`,
      );
      return;
    }

    let newState: string;
    if (job.state === 'FINISHED') {
      // If already finished, always keep it as FINISHED.
      newState = 'FINISHED';
    } else {
      newState =
        currentProgress.repeats >= MAX_REPEATS_TO_FINISH ||
        currentProgress.processed === currentProgress.total
          ? 'FINISHED'
          : 'RUNNING';
    }

    if (job.state === newState) return;

    const { error: updateError } = await supabase
      .from('ai_jobs')
      .update({ state: newState })
      .eq('id', jobId);
    if (updateError) {
      this.logger.error(
        `Error updating state for job ${jobId}: ${updateError.message}`,
      );
      return;
    }

    // Append finished date if transitioning to FINISHED and if needed.
    if (
      newState === 'FINISHED' &&
      Array.isArray(job.start_dates) &&
      Array.isArray(job.end_dates) &&
      job.start_dates.length > job.end_dates.length
    ) {
      const { error: endDateError } = await supabase.rpc('append_end_date', {
        job_id: jobId,
      });
      if (endDateError) {
        this.logger.error(
          `Error appending end date for job ${jobId}: ${endDateError.message}`,
        );
      }
    }
  }

  // Clean up job progress entries that are stale.
  private cleanupCompletedJobs() {
    for (const [jobId, progressHistory] of this.jobProgress.entries()) {
      const lastEntry = progressHistory[progressHistory.length - 1];
      if (lastEntry && lastEntry.repeats >= MAX_REPEATS_TO_FINISH) {
        this.jobProgress.delete(jobId);
      }
    }
  }

  // External access methods for in-memory job progress.
  getJobProgressFromMemory(jobId: string): {
    processed: number;
    total: number;
    repeats: number;
    changedRepeats: number;
  } | null {
    const progressHistory = this.jobProgress.get(jobId);
    return progressHistory && progressHistory.length > 0
      ? progressHistory[progressHistory.length - 1]
      : null;
  }

  getJobProgressHistory(jobId: string):
    | {
        processed: number;
        total: number;
        repeats: number;
        changedRepeats: number;
      }[]
    | null {
    const progressHistory = this.jobProgress.get(jobId);
    return progressHistory ? [...progressHistory] : null;
  }

  setJobProgressHistory(
    jobId: string,
    history: {
      processed: number;
      total: number;
      repeats?: number;
      changedRepeats?: number;
    }[],
  ): void {
    if (!Array.isArray(history)) return;
    const normalizedHistory = history.map((entry) => ({
      total: entry.total,
      processed: entry.processed,
      repeats: entry.repeats ?? 0,
      changedRepeats: entry.changedRepeats ?? 0,
    }));
    this.jobProgress.set(jobId, normalizedHistory);
  }
}
