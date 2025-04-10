import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_REPEATS = 10;

@Injectable()
export class FramesExtractionStateCron {
  // In-memory storage for extraction progress
  private extractionProgress: Map<
    string,
    { total: number; extracted: number; repeats: number }[]
  > = new Map();

  constructor(private readonly db: SupabaseService) {}

  @Cron(CronExpression.EVERY_30_SECONDS)
  async analyzeExtractionProgress() {
    const supabase = this.db.getClient();

    try {
      // Set statement timeout to 5 seconds
      await supabase.rpc('set_statement_timeout', { timeout_ms: 5000 });

      const { data: monitoredVideos, error: videosError } = await supabase
        .from('insta_content')
        .select('code, publish_date, is_extracted')
        .eq('is_monitored', true);

      if (videosError) {
        console.error('Error fetching monitored videos:', videosError.message);
        return;
      }

      if (!monitoredVideos?.length) return;

      for (const video of monitoredVideos) {
        try {
          const currentProgress = await this.getCurrentProgress(video.code);
          if (!currentProgress) continue;

          // Initialize progress history if needed
          if (!this.extractionProgress.has(video.code)) {
            this.extractionProgress.set(video.code, []);
          }

          const progressHistory = this.extractionProgress.get(video.code);
          if (!progressHistory) continue; // Safety check

          const lastProgress =
            progressHistory.length > 0
              ? progressHistory[progressHistory.length - 1]
              : null;

          // If the video is already marked finished but there is still work to do,
          // restart the extraction.
          if (
            video.is_extracted === false &&
            currentProgress.total > currentProgress.extracted
          ) {
            await this.restartExtraction(video.code);
            currentProgress.repeats = 0;
          } else if (
            lastProgress &&
            lastProgress.extracted === currentProgress.extracted &&
            lastProgress.total === currentProgress.total
          ) {
            currentProgress.repeats = lastProgress.repeats + 1;
          } else {
            currentProgress.repeats = 0;
          }

          progressHistory.push(currentProgress);

          if (progressHistory.length > MAX_REPEATS) {
            progressHistory.shift();
          }

          await this.updateExtractionState(video.code, currentProgress);
        } catch (error) {
          console.error(`Error processing video ${video.code}:`, error);
        }
      }

      this.cleanupCompletedExtractions();
    } catch (error) {
      console.error('Error in analyzeExtractionProgress:', error);
    }
  }

  private async getCurrentProgress(
    code: string,
  ): Promise<{ total: number; extracted: number; repeats: number } | null> {
    try {
      const supabase = this.db.getClient();

      // Set statement timeout for this query
      await supabase.rpc('set_statement_timeout', { timeout_ms: 5000 });

      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', code)
        .single();

      if (videoError) {
        console.error(
          `Error fetching video data for ${code}:`,
          videoError.message,
        );
        return null;
      }

      const isoPublishDate = new Date(videoData.publish_date).toISOString();

      const { data, error } = await supabase.rpc(
        'get_watched_and_extracted_stats',
        {
          p_date: isoPublishDate,
        },
      );

      if (error) {
        console.error(`Error getting stats for ${code}:`, error.message);
        return null;
      }

      const stats = data && data[0] ? data[0] : { total: 0, extracted: 0 };

      return {
        total: stats.total || 0,
        extracted: stats.extracted || 0,
        repeats: 0,
      };
    } catch (error) {
      console.error(`Error getting progress for video ${code}:`, error);
      return null;
    }
  }

  private async restartExtraction(code: string): Promise<void> {
    const supabase = this.db.getClient();

    const { error: updateError } = await supabase
      .from('insta_content')
      .update({ is_extracted: true }) // Mark as running (extraction in progress)
      .eq('code', code);

    if (updateError) {
      console.error(
        `Error restarting extraction for ${code}:`,
        updateError.message,
      );
      return;
    }

    // Clear the progress history for this video
    this.extractionProgress.delete(code);
  }

  private async updateExtractionState(
    code: string,
    currentProgress: { total: number; extracted: number; repeats: number },
  ): Promise<void> {
    const supabase = this.db.getClient();

    // Compute whether we should finish extraction:
    // Finished if we've extracted everything and the progress hasn't changed for MAX_REPEATS.
    const shouldFinish =
      currentProgress.repeats >= MAX_REPEATS &&
      currentProgress.extracted === currentProgress.total;

    // By design, is_extracted === false means finished.
    let newState = shouldFinish ? false : true;

    // Fetch the latest state of the video from the database.
    const { data: job, error: jobError } = await supabase
      .from('insta_content')
      .select('is_extracted')
      .eq('code', code)
      .single();

    if (jobError) {
      console.error(
        `Error fetching state for video ${code}:`,
        jobError.message,
      );
      return;
    }

    // If the video is already finished, lock the state to finished.
    if (job.is_extracted === false) {
      newState = false;
    }

    // Only update if there is a change in state.
    if (job.is_extracted === newState) return;

    const { error: updateError } = await supabase
      .from('insta_content')
      .update({ is_extracted: newState })
      .eq('code', code);

    if (updateError) {
      console.error(`Error updating state for ${code}:`, updateError.message);
      return;
    }
  }

  private cleanupCompletedExtractions() {
    for (const [code, progress] of this.extractionProgress.entries()) {
      const lastProgress = progress[progress.length - 1];
      if (lastProgress?.repeats >= MAX_REPEATS) {
        this.extractionProgress.delete(code);
      }
    }
  }

  // Helper getters / setters for extraction progress

  getExtractionProgressFromMemory(
    code: string,
  ): { total: number; extracted: number; repeats: number } | null {
    const progressHistory = this.extractionProgress.get(code);
    if (!progressHistory || progressHistory.length === 0) {
      return null;
    }
    return progressHistory[progressHistory.length - 1];
  }

  getExtractionProgressHistory(
    code: string,
  ): { total: number; extracted: number; repeats: number }[] | null {
    const progressHistory = this.extractionProgress.get(code);
    if (!progressHistory || progressHistory.length === 0) {
      return null;
    }
    return [...progressHistory];
  }

  setExtractionProgressHistory(
    code: string,
    history: { total: number; extracted: number; repeats?: number }[],
  ): void {
    if (!Array.isArray(history)) return;
    const normalizedHistory = history.map((entry) => ({
      total: entry.total,
      extracted: entry.extracted,
      repeats: entry.repeats ?? 0,
    }));
    this.extractionProgress.set(code, normalizedHistory);
  }
}
