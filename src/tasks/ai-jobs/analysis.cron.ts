import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_REPEATS_TO_FINISH = 100; // cycles of stagnant progress to mark as finished (for running jobs)
// const MAX_REPEATS_TO_RUN = 3; // removed automatic restart threshold

// Track both stagnant (for running jobs) and changed progress (for finished jobs)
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
        const progressHistory = this.jobProgress.get(job.id)!;
        const lastProgress =
          progressHistory.length > 0
            ? progressHistory[progressHistory.length - 1]
            : null;

        if (job.state === 'FINISHED') {
          // For a finished job, we record changes but do not trigger an automatic restart.
          currentProgress.changedRepeats = lastProgress
            ? this.calculateChangedRepeats(lastProgress, currentProgress)
            : 0;
          // Carry over the 'repeats' if needed, though they are not used here.
          currentProgress.repeats = lastProgress ? lastProgress.repeats : 0;
          // **Removed restart logic:** We no longer restart a finished job automatically.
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

        // Save current progress entry.
        progressHistory.push(currentProgress);
        // Keep history capped to avoid unbounded memory growth.
        if (progressHistory.length > MAX_REPEATS_TO_FINISH) {
          progressHistory.shift();
        }

        // Update job state based on current progress.
        await this.updateJobState(job.id, job.state, currentProgress);
      } catch (error) {
        this.logger.error(`Error processing job ${job.id}: ${error}`);
      }
    }

    this.cleanupCompletedJobs();
  }

  // Increment changedRepeats if progress has changed compared to the last entry.
  private calculateChangedRepeats(
    last: JobProgressEntry,
    current: {
      processed: number;
      total: number;
      repeats?: number;
      changedRepeats?: number;
    },
  ): number {
    if (last.processed !== current.processed || last.total !== current.total) {
      return last.changedRepeats + 1;
    }
    // No new change—preserve the finished status.
    return last.changedRepeats;
  }

  // Wrap RPC call with a retry mechanism.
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

      return { total, processed, repeats: 0, changedRepeats: 0 };
    } catch (error) {
      this.logger.error(`Error getting progress for job ${jobId}: ${error}`);
      return null;
    }
  }

  // Restart job by updating its state back to RUNNING.
  // Note: In the revised logic, we no longer call this method automatically for finished jobs.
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

  // Update the job state. If the job is already finished, keep it as FINISHED.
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
    // Query additional fields start_videos and end_videos along with dates.
    const { data: job, error: jobError } = await supabase
      .from('ai_jobs')
      .select('state, start_dates, end_dates, start_videos, end_videos')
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
      // Preserve the finished state.
      newState = 'FINISHED';
    } else {
      // For running jobs, mark as FINISHED if progress has stagnated or processing is complete.
      newState =
        currentProgress.repeats >= MAX_REPEATS_TO_FINISH ||
        currentProgress.processed === currentProgress.total
          ? 'FINISHED'
          : 'RUNNING';
    }

    // If the state hasn't changed, no need to update.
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

    // If transitioning to FINISHED, handle appending additional metadata.
    if (newState === 'FINISHED') {
      // Append end date only if there is a pending run (start_dates.length > end_dates.length)
      if (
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

      // Append processed videos only if there is a pending run (start_videos.length > end_videos.length)
      if (
        Array.isArray(job.start_videos) &&
        Array.isArray(job.end_videos) &&
        job.start_videos.length > job.end_videos.length
      ) {
        const { error: endVideosError } = await supabase.rpc(
          'append_end_video',
          {
            job_id: jobId,
            video_batch: currentProgress.processed,
          },
        );
        if (endVideosError) {
          this.logger.error(
            `Error appending end videos for job ${jobId}: ${endVideosError.message}`,
          );
        }
      }
    }
  }

  // Clean up in-memory job progress entries that have become stale.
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
