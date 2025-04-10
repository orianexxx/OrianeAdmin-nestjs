import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';

const MAX_STAGNANT = 10;
const RESTART_THRESHOLD = 3; // Only restart if there have been at least 3 stagnant cycles

interface ExtractionProgressEntry {
  total: number;
  extracted: number;
  repeats: number;
}

@Injectable()
export class FramesExtractionStateCron {
  private readonly logger = new Logger(FramesExtractionStateCron.name);
  // In-memory storage for extraction progress keyed by video code.
  private extractionProgress: Map<string, ExtractionProgressEntry[]> =
    new Map();

  constructor(private readonly db: SupabaseService) {}

  @Cron(CronExpression.EVERY_30_SECONDS)
  async analyzeExtractionProgress() {
    const supabase = this.db.getClient();

    try {
      // Set a statement timeout to limit long-running queries.
      await this.setTimeout(5000);

      const { data: monitoredVideos, error: videosError } = await supabase
        .from('insta_content')
        .select('code, publish_date, is_extracted')
        .eq('is_monitored', true);

      if (videosError) {
        this.logger.error(
          `Error fetching monitored videos: ${videosError.message}`,
        );
        return;
      }

      if (!monitoredVideos || monitoredVideos.length === 0) return;

      for (const video of monitoredVideos) {
        try {
          const currentProgress = await this.getCurrentProgress(video.code);
          if (!currentProgress) continue;

          // Initialize progress history if needed.
          if (!this.extractionProgress.has(video.code)) {
            this.extractionProgress.set(video.code, []);
          }
          const progressHistory = this.extractionProgress.get(video.code)!;
          const lastProgress =
            progressHistory.length > 0
              ? progressHistory[progressHistory.length - 1]
              : null;

          // If the video is marked finished (is_extracted === false) but not all frames are extracted,
          // consider restarting extraction if a minimum stagnant period has been reached.
          if (
            video.is_extracted === false &&
            currentProgress.total > currentProgress.extracted &&
            lastProgress?.repeats >= RESTART_THRESHOLD
          ) {
            this.logger.log(
              `Restarting extraction for video ${video.code} after ${lastProgress.repeats} stagnant cycles.`,
            );
            await this.restartExtraction(video.code);
            currentProgress.repeats = 0;
          }
          // If progress hasn't changed, increment the stagnant counter.
          else if (
            lastProgress &&
            lastProgress.extracted === currentProgress.extracted &&
            lastProgress.total === currentProgress.total
          ) {
            currentProgress.repeats = lastProgress.repeats + 1;
          } else {
            currentProgress.repeats = 0;
          }

          progressHistory.push(currentProgress);
          if (progressHistory.length > MAX_STAGNANT) {
            progressHistory.shift();
          }

          await this.updateExtractionState(video.code, currentProgress);
        } catch (error) {
          this.logger.error(`Error processing video ${video.code}: ${error}`);
        }
      }

      this.cleanupCompletedExtractions();
    } catch (error) {
      this.logger.error(`Error in analyzeExtractionProgress: ${error}`);
    }
  }

  // Helper to set statement timeout on the Supabase client.
  private async setTimeout(timeoutMs: number): Promise<void> {
    const supabase = this.db.getClient();
    try {
      const { error } = await supabase.rpc('set_statement_timeout', {
        timeout_ms: timeoutMs,
      });
      if (error) {
        this.logger.warn(`Failed to set statement timeout: ${error.message}`);
      }
    } catch (error) {
      this.logger.error(`Error setting statement timeout: ${error}`);
    }
  }

  // Retrieves current extraction progress stats via RPC.
  private async getCurrentProgress(
    code: string,
  ): Promise<ExtractionProgressEntry | null> {
    const supabase = this.db.getClient();
    try {
      await this.setTimeout(5000);

      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('code', code)
        .single();

      if (videoError) {
        this.logger.error(
          `Error fetching video data for ${code}: ${videoError.message}`,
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
        this.logger.error(`Error getting stats for ${code}: ${error.message}`);
        return null;
      }

      const stats = data && data[0] ? data[0] : { total: 0, extracted: 0 };

      return {
        total: stats.total || 0,
        extracted: stats.extracted || 0,
        repeats: 0,
      };
    } catch (error) {
      this.logger.error(`Error getting progress for video ${code}: ${error}`);
      return null;
    }
  }

  // Restart extraction by updating the video record and clearing its progress history.
  private async restartExtraction(code: string): Promise<void> {
    const supabase = this.db.getClient();
    try {
      const { error: updateError } = await supabase
        .from('insta_content')
        .update({ is_extracted: true }) // Mark extraction as running.
        .eq('code', code);

      if (updateError) {
        this.logger.error(
          `Error restarting extraction for ${code}: ${updateError.message}`,
        );
        return;
      }

      this.extractionProgress.delete(code);
      this.logger.log(`Extraction restarted for video ${code}`);
    } catch (error) {
      this.logger.error(
        `Exception restarting extraction for ${code}: ${error}`,
      );
    }
  }

  // Update the extraction state in the database based on the current progress.
  private async updateExtractionState(
    code: string,
    currentProgress: ExtractionProgressEntry,
  ): Promise<void> {
    const supabase = this.db.getClient();
    try {
      // Determine if extraction should be marked as finished.
      const shouldFinish =
        currentProgress.repeats >= MAX_STAGNANT &&
        currentProgress.extracted === currentProgress.total;
      // Convention: is_extracted === false means finished.
      let newState = shouldFinish ? false : true;

      const { data: video, error: videoError } = await supabase
        .from('insta_content')
        .select('is_extracted')
        .eq('code', code)
        .single();

      if (videoError) {
        this.logger.error(
          `Error fetching state for video ${code}: ${videoError.message}`,
        );
        return;
      }

      // Preserve finished state if already set.
      if (video.is_extracted === false) {
        newState = false;
      }

      if (video.is_extracted === newState) return;

      const { error: updateError } = await supabase
        .from('insta_content')
        .update({ is_extracted: newState })
        .eq('code', code);

      if (updateError) {
        this.logger.error(
          `Error updating state for ${code}: ${updateError.message}`,
        );
      } else {
        this.logger.log(
          `Extraction state updated for video ${code}: ${newState ? 'in progress' : 'finished'}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Exception updating extraction state for video ${code}: ${error}`,
      );
    }
  }

  // Remove progress histories that have reached the maximum stagnant cycle count.
  private cleanupCompletedExtractions() {
    for (const [code, progressHistory] of this.extractionProgress.entries()) {
      const lastProgress = progressHistory[progressHistory.length - 1];
      if (lastProgress?.repeats >= MAX_STAGNANT) {
        this.extractionProgress.delete(code);
        this.logger.log(`Cleaned up extraction progress for video ${code}`);
      }
    }
  }

  // External access helper methods.
  getExtractionProgressFromMemory(
    code: string,
  ): ExtractionProgressEntry | null {
    const progressHistory = this.extractionProgress.get(code);
    if (!progressHistory || progressHistory.length === 0) return null;
    return progressHistory[progressHistory.length - 1];
  }

  getExtractionProgressHistory(code: string): ExtractionProgressEntry[] | null {
    const progressHistory = this.extractionProgress.get(code);
    if (!progressHistory || progressHistory.length === 0) return null;
    return [...progressHistory];
  }

  setExtractionProgressHistory(
    code: string,
    history: Partial<ExtractionProgressEntry>[],
  ): void {
    if (!Array.isArray(history)) return;
    const normalizedHistory = history.map((entry) => ({
      total: entry.total || 0,
      extracted: entry.extracted || 0,
      repeats: entry.repeats ?? 0,
    }));
    this.extractionProgress.set(code, normalizedHistory);
  }
}
