import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_REPEATS = 10;

@Injectable()
export class AiJobsAnalysisStateCron {
  // In-memory storage for job progress
  private jobProgress: Map<
    string,
    { processed: number; total: number; repeats: number }[]
  > = new Map();

  constructor(private readonly db: SupabaseService) {}

  @Cron(CronExpression.EVERY_30_SECONDS)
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

        // Check if we need to restart a FINISHED job
        if (
          job.state === 'FINISHED' &&
          currentProgress.total > currentProgress.processed
        ) {
          // There's new content to analyze, restart the job
          await this.restartJob(job.id);
          currentProgress.repeats = 0;
        }
        // Check if progress has changed
        else if (
          lastProgress &&
          lastProgress.processed === currentProgress.processed &&
          lastProgress.total === currentProgress.total
        ) {
          // Progress hasn't changed, increment repeats
          currentProgress.repeats = lastProgress.repeats + 1;
        } else {
          // Progress has changed, reset repeats
          currentProgress.repeats = 0;
        }

        // Add to history
        progressHistory.push(currentProgress);

        // Keep only last MAX_REPEATS entries
        if (progressHistory.length > MAX_REPEATS) {
          progressHistory.shift();
        }

        // Update job state if needed
        await this.updateJobState(job.id, currentProgress);
      } catch (error) {
        console.error(`Error processing job ${job.id}:`, error);
      }
    }

    // Clean up completed jobs from memory that haven't changed in a while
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

      // Get total and analyzed counts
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
        repeats: 0,
      };
    } catch (error) {
      console.error(`Error getting progress for job ${jobId}:`, error);
      return null;
    }
  }

  private async restartJob(jobId: string): Promise<void> {
    const supabase = this.db.getClient();

    // Update state to RUNNING and clear the progress tracking
    const { error: updateError } = await supabase
      .from('ai_jobs')
      .update({
        state: 'RUNNING',
        // Reset any other relevant fields if needed
      })
      .eq('id', jobId);

    if (updateError) {
      console.error(`Error restarting job ${jobId}:`, updateError);
      return;
    }

    // Clear the progress history for this job
    this.jobProgress.delete(jobId);
  }

  private async updateJobState(
    jobId: string,
    currentProgress: { total: number; processed: number; repeats: number },
  ): Promise<void> {
    const supabase = this.db.getClient();

    // Determine if the job should be finished: progress has not changed for MAX_REPEATS cycles
    // and everything has been processed.
    const shouldFinish =
      currentProgress.repeats >= MAX_REPEATS &&
      currentProgress.processed === currentProgress.total;

    // Decide new state based on progress
    const newState = shouldFinish ? 'FINISHED' : 'RUNNING';

    // Fetch current job details including state, start_dates, and end_dates arrays.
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

    // If current state is already FINISHED and new state is FINISHED,
    // no update is needed.
    if (job.state === 'FINISHED' && newState === 'FINISHED') return;

    // Update the job state only if there's a change.
    if (job.state !== newState) {
      const { error: updateError } = await supabase
        .from('ai_jobs')
        .update({ state: newState })
        .eq('id', jobId);

      if (updateError) {
        console.error(`Error updating state for job ${jobId}:`, updateError);
        return;
      }
    }

    // If transitioning to FINISHED and ensuring we add exactly one finished date:
    // Only append a finished date if there are more start_dates than end_dates.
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
      // Only remove from memory if it's been stable for MAX_REPEATS
      if (lastProgress?.repeats >= MAX_REPEATS) {
        this.jobProgress.delete(jobId);
      }
    }
  }

  /**
   * Get the latest progress entry for a job from memory
   * @param jobId The job ID to get progress for
   * @returns The latest progress entry or null if not found
   */
  getJobProgressFromMemory(
    jobId: string,
  ): { processed: number; total: number; repeats: number } | null {
    const progressHistory = this.jobProgress.get(jobId);
    if (!progressHistory || progressHistory.length === 0) {
      return null;
    }
    return progressHistory[progressHistory.length - 1];
  }

  /**
   * Get the full progress history for a job from memory
   * @param jobId The job ID to get history for
   * @returns Array of progress entries or null if not found
   */
  getJobProgressHistory(
    jobId: string,
  ): { processed: number; total: number; repeats: number }[] | null {
    const progressHistory = this.jobProgress.get(jobId);
    if (!progressHistory) {
      return null;
    }
    return [...progressHistory]; // Return a copy to prevent external modifications
  }

  /**
   * Manually set the job progress history for a given job.
   * @param jobId The job ID
   * @param history Array of progress entries to store
   */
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
