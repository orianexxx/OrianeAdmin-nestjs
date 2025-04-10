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
            // Increment a separate counter for changed progress
            currentProgress.repeats = (lastProgress.repeats || 0) + 1;
          } else {
            currentProgress.repeats = 0;
          }

          // Only if we see consistent change for MAX_REPEATS_TO_RUN cycles
          // and there is new content to process, then restart the job.
          if (
            currentProgress.repeats >= MAX_REPEATS_TO_RUN &&
            currentProgress.total > currentProgress.processed
          ) {
            // Restarting the job will update the state to RUNNING and clear memory for this job.
            await this.restartJob(job.id);
            // Clear the history after restart to start fresh monitoring.
            this.jobProgress.delete(job.id);
            // Skip further processing for this job in the current cycle.
            continue;
          }
        } else {
          // For non-finished jobs, check if the progress is stagnant:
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

        // Update the job state as needed (this will handle appending end_dates correctly)
        await this.updateJobState(job.id, currentProgress);
      } catch (error) {
        console.error(`Error processing job ${job.id}:`, error);
      }
    }

    // Clean up in-memory data for jobs that have been stable for MAX_REPEATS_TO_FINISH cycles.
    this.cleanupCompletedJobs();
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

      if (jobError)
        throw new Error(`Error fetching job data: ${jobError.message}`);

      // Get total and analyzed counts concurrently
      const [totalResult, analyzedResult] = await Promise.all([
        supabase.rpc('get_total_content_count', {
          p_date: jobData.published_date,
        }),
        supabase.rpc('get_analyzed_count', {
          p_job_id: jobId,
        }),
      ]);

      if (totalResult.error)
        throw new Error(
          `Error getting total count: ${totalResult.error.message}`,
        );
      if (analyzedResult.error)
        throw new Error(
          `Error getting analyzed count: ${analyzedResult.error.message}`,
        );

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

    // Update state to RUNNING and optionally reset any other relevant fields
    const { error: updateError } = await supabase
      .from('ai_jobs')
      .update({
        state: 'RUNNING',
      })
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

    // Determine if the job should be marked as finished.
    // For non-finished jobs, we require stagnant progress (no change) for MAX_REPEATS_TO_FINISH cycles
    // and that the work is complete.
    const shouldFinish =
      currentProgress.repeats >= MAX_REPEATS_TO_FINISH &&
      currentProgress.processed === currentProgress.total;

    // Decide new state based on progress.
    // When progress is changing in FINISHED state, we handle the transition externally (via restartJob).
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

    // If the current state is already FINISHED and new state is FINISHED,
    // no update is needed.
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

    // Append a finished date ONLY if transitioning to FINISHED and:
    // a) both start_dates and end_dates are arrays, and
    // b) there are fewer end_dates than start_dates.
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
    // Remove jobs from memory that have been stable (stagnant progress)
    // for at least MAX_REPEATS_TO_FINISH cycles.
    for (const [jobId, progress] of this.jobProgress.entries()) {
      const lastProgress = progress[progress.length - 1];
      if (lastProgress?.repeats >= MAX_REPEATS_TO_FINISH) {
        this.jobProgress.delete(jobId);
      }
    }
  }

  // Helper methods for external access (getters and setter for job progress)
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
