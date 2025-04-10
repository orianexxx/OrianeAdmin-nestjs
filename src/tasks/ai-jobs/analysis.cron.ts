import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_REPEATS_TO_FINISH = 10; // cycles with stagnant progress to mark as finished
const MAX_REPEATS_TO_RUN = 3; // cycles with changed progress to trigger a restart from FINISHED

// We’re adding an optional changedRepeats property to track changed progress counts.
interface JobProgressEntry {
  processed: number;
  total: number;
  repeats: number; // for stagnant progress (used when job is running)
  changedRepeats?: number; // for tracking changed progress when job is FINISHED
}

@Injectable()
export class AiJobsAnalysisStateCron {
  // In-memory storage for job progress (each job id maps to a history of progress entries)
  private jobProgress: Map<string, JobProgressEntry[]> = new Map();

  constructor(private readonly db: SupabaseService) {}

  @Cron(CronExpression.EVERY_10_SECONDS)
  async analyzeJobsProgress() {
    const supabase = this.db.getClient();

    // Get ALL jobs, regardless of state
    const { data: jobs, error: jobsError } = await supabase
      .from('ai_jobs')
      .select('id, state, monitored_video, published_date');

    if (jobsError) {
      console.error('Error fetching jobs:', jobsError.message);
      return;
    }

    if (!jobs?.length) return;

    for (const job of jobs) {
      try {
        // Get current progress including total count
        const currentProgress = await this.getCurrentProgress(job.id);
        if (!currentProgress) continue;

        // Initialize progress history if needed
        if (!this.jobProgress.has(job.id)) {
          this.jobProgress.set(job.id, []);
        }

        const progressHistory = this.jobProgress.get(job.id);
        const lastProgress = progressHistory[progressHistory.length - 1];

        if (job.state === 'FINISHED') {
          // When the job is finished, we only want to transition it back to RUNNING
          // if the current progress has changed compared to the last cycle.
          if (
            lastProgress &&
            (lastProgress.processed !== currentProgress.processed ||
              lastProgress.total !== currentProgress.total)
          ) {
            // Increment the counter for changed progress
            currentProgress.repeats = (lastProgress.repeats || 0) + 1;
          } else {
            currentProgress.repeats = 0;
          }

          // Only if we see consistent change for MAX_REPEATS_TO_RUN cycles and new content exists,
          // then restart the job.
          if (
            currentProgress.repeats >= MAX_REPEATS_TO_RUN &&
            currentProgress.total > currentProgress.processed
          ) {
            await this.restartJob(job.id);
            this.jobProgress.delete(job.id);
            continue; // Skip further processing for this job in the current cycle.
          }
        } else {
          // For non-finished jobs, check if progress is stagnant
          if (
            lastProgress &&
            lastProgress.processed === currentProgress.processed &&
            lastProgress.total === currentProgress.total
          ) {
            currentProgress.repeats = lastProgress.repeats + 1;
          } else {
            currentProgress.repeats = 0;
          }
        }

        // Save the current progress entry
        progressHistory.push(currentProgress);
        // Keep history under the threshold to avoid unbounded memory growth.
        if (progressHistory.length > MAX_REPEATS_TO_FINISH) {
          progressHistory.shift();
        }

        // Update job state (this includes appending end_dates appropriately)
        await this.updateJobState(job.id, currentProgress);
      } catch (error) {
        console.error(`Error processing job ${job.id}:`, error);
      }
    }

    // Clean up in-memory data for jobs that have been stable for MAX_REPEATS_TO_FINISH cycles.
    this.cleanupCompletedJobs();
  }

  // Helper method: retry an async operation (such as an RPC call)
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
      console.warn(
        `RPC ${rpcName} failed on attempt ${attempt + 1}: ${result.error.message}`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    throw new Error(
      `RPC ${rpcName} failed after ${retries} attempts: ${lastError.message}`,
    );
  }

  private async getCurrentProgress(
    jobId: string,
  ): Promise<{ total: number; processed: number; repeats: number } | null> {
    try {
      const supabase = this.db.getClient();

      // Get job details
      const { data: jobData, error: jobError } = await supabase
        .from('ai_jobs')
        .select('monitored_video, published_date')
        .eq('id', jobId)
        .single();

      if (jobError) {
        throw new Error(`Error fetching job data: ${jobError.message}`);
      }

      // Use retry logic when calling the RPC functions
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
        repeats: 0, // initial repeat count
      };
    } catch (error) {
      console.error(`Error getting progress for job ${jobId}:`, error);
      return null;
    }
  }

  private async restartJob(jobId: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error: updateError } = await supabase
      .from('ai_jobs')
      .update({ state: 'RUNNING' })
      .eq('id', jobId);

    if (updateError) {
      console.error(`Error restarting job ${jobId}:`, updateError.message);
      return;
    }
    // Clear the in-memory progress history for this job
    this.jobProgress.delete(jobId);
  }

  private async updateJobState(
    jobId: string,
    currentProgress: { total: number; processed: number; repeats: number },
  ): Promise<void> {
    const supabase = this.db.getClient();

    // Mark as finished if job has been stagnant for MAX_REPEATS_TO_FINISH cycles or is fully processed.
    const shouldFinish =
      currentProgress.repeats >= MAX_REPEATS_TO_FINISH ||
      currentProgress.processed === currentProgress.total;
    const newState = shouldFinish ? 'FINISHED' : 'RUNNING';

    // Fetch current job details including state and the start_dates/end_dates arrays.
    const { data: job, error: jobError } = await supabase
      .from('ai_jobs')
      .select('state, start_dates, end_dates')
      .eq('id', jobId)
      .single();

    if (jobError) {
      console.error(
        `Error fetching job state for job ${jobId}:`,
        jobError.message,
      );
      return;
    }

    // Avoid updating if the job state is already FINISHED and remains FINISHED.
    if (job.state === 'FINISHED' && newState === 'FINISHED') return;

    // Update the job state only if it has changed.
    if (job.state !== newState) {
      const { error: updateError } = await supabase
        .from('ai_jobs')
        .update({ state: newState })
        .eq('id', jobId);
      if (updateError) {
        console.error(
          `Error updating state for job ${jobId}:`,
          updateError.message,
        );
        return;
      }
    }

    // Append a finished date only if transitioning to FINISHED and there are fewer end_dates than start_dates.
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
        console.error(
          `Error appending end date for job ${jobId}:`,
          endDateError.message,
        );
      }
    }
  }

  private cleanupCompletedJobs() {
    for (const [jobId, progress] of this.jobProgress.entries()) {
      const lastProgress = progress[progress.length - 1];
      if (lastProgress?.repeats >= MAX_REPEATS_TO_FINISH) {
        this.jobProgress.delete(jobId);
      }
    }
  }

  // Helper methods for external access to job progress history.
  getJobProgressFromMemory(
    jobId: string,
  ): { processed: number; total: number; repeats: number } | null {
    const progressHistory = this.jobProgress.get(jobId);
    if (!progressHistory || progressHistory.length === 0) {
      return null;
    }
    return progressHistory[progressHistory.length - 1];
  }

  getJobProgressHistory(
    jobId: string,
  ): { processed: number; total: number; repeats: number }[] | null {
    const progressHistory = this.jobProgress.get(jobId);
    if (!progressHistory) {
      return null;
    }
    return [...progressHistory];
  }

  setJobProgressHistory(
    jobId: string,
    history: { processed: number; total: number; repeats?: number }[],
  ): void {
    if (!Array.isArray(history)) return;
    const normalizedHistory = history.map((entry) => ({
      total: entry.total,
      processed: entry.processed,
      repeats: entry.repeats ?? 0,
    }));
    this.jobProgress.set(jobId, normalizedHistory);
  }
}
