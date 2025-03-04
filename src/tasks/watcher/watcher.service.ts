import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { type AxiosResponse } from 'axios';
import { firstValueFrom } from 'rxjs';
import { cleanURL, sleep } from '../../utils';
import { SupabaseService } from '../../database/supabase.service';

@Injectable()
export class WatcherService {
  private readonly logger = new Logger(WatcherService.name);
  private AI_URL: string;
  private headers: Record<string, string>;
  private limit: number;
  private sleep: number;

  constructor(
    private readonly httpService: HttpService,
    private readonly supabase: SupabaseService,
  ) {
    const SLEEP_SECONDS = 0;
    const ROWS_LIMIT = 10000;
    const AI_USER = process.env.AI_USER;
    const AI_PASS = process.env.AI_PASS;
    const BASE_URL = process.env.AI_SERVER;
    const ENDPOINT = '/instagram/reels-video-comparator';
    const token = Buffer.from(`${AI_USER}:${AI_PASS}`).toString('base64');
    this.headers = {
      Authorization: `Basic ${token}`,
    };
    this.AI_URL = cleanURL(BASE_URL + ENDPOINT);
    this.limit = ROWS_LIMIT;
    this.sleep = SLEEP_SECONDS;
  }

  /**
   * This cron job runs every day at 03:00am UTC. It:
   *   1. Fetches all protected content and watched content.
   *   2. For each pair, builds a codeCombination.
   *   3. Checks if the combination exists in ai_results (skip if exists).
   *   4. Otherwise, calls the AI API with the two short video codes.
   *   5. If the API returns an error, store the error in ai_errors.
   *   6. Otherwise, store the result in ai_results.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handleCron() {
    try {
      const { data: protectedContent, error: protectedError } =
        await this.supabase
          .getClient()
          .from('protected_content')
          .select('id, code')
          .limit(this.limit);

      if (protectedError) {
        this.logger.error(
          `Error fetching protected content: ${protectedError.message}`,
        );
        return;
      }
      if (!protectedContent || protectedContent.length === 0) {
        this.logger.warn('No protected content found');
        return;
      }

      const { data: watchedContent, error: watchedError } = await this.supabase
        .getClient()
        .from('watched_content')
        .select('id, code')
        .limit(this.limit);

      if (watchedError) {
        this.logger.error(
          `Error fetching watched content: ${watchedError.message}`,
        );
        return;
      }
      if (!watchedContent || watchedContent.length === 0) {
        this.logger.warn('No watched content found');
        return;
      }

      for (let i = 0; i < protectedContent.length; i++) {
        if (!protectedContent[i].code) {
          continue;
        }
        for (let j = 0; j < watchedContent.length; j++) {
          if (!watchedContent[j].code) {
            continue;
          }
          await sleep(this.sleep * 1000);
          const protectedShortcode = protectedContent[i].code;
          const watchedShortcode = watchedContent[j].code;
          const codeCombination = protectedShortcode + watchedShortcode;

          const { data: existingRecord, error: existingError } =
            await this.supabase
              .getClient()
              .from('ai_results')
              .select('code_combination')
              .eq('code_combination', codeCombination)
              .limit(1)
              .maybeSingle();

          if (existingError) {
            this.logger.error(
              `Error checking code combination ${codeCombination}: ${existingError.message}`,
            );
            continue;
          }

          if (existingRecord) {
            this.logger.log(
              `Combination ${codeCombination} already processed. Skipping.`,
            );
            continue;
          }

          const queryParams = `?url1_or_shortcode1=${protectedShortcode}&url2_or_shortcode2=${watchedShortcode}`;
          const url = cleanURL(this.AI_URL + queryParams);

          this.logger.log(url);

          let response: AxiosResponse<any, { headers: Record<string, string> }>;
          try {
            response = await firstValueFrom(
              this.httpService.get(url, { headers: this.headers }),
            );
          } catch (apiError) {
            this.logger.error(
              `API call failed for combination ${protectedShortcode} + ${watchedShortcode}: ${apiError.message}`,
            );
            await this.supabase.getClient().from('ai_errors').insert({
              code_combination: codeCombination,
              error_message: apiError.message,
              protected_id: protectedContent[i].id,
              watched_id: watchedContent[j].id,
            });
            continue;
          }

          if (response.data.error) {
            this.logger.error(
              `AI API returned error for combination ${codeCombination}: ${response.data.error}`,
            );
            await this.supabase.getClient().from('ai_errors').insert({
              code_combination: codeCombination,
              error_message: response.data.error,
              protected_id: protectedContent[i].id,
              watched_id: watchedContent[j].id,
            });
            continue;
          }

          const resultData = {
            protected_id: protectedContent[i].id,
            protected_mb: response.data.metadata.video1_size_in_mb,
            protected_width: response.data.metadata.video1_resolution[0],
            protected_height: response.data.metadata.video1_resolution[1],
            protected_quality: response.data.metadata.video1_quality,
            protected_duration_in_secs:
              response.data.metadata.video1_duration_in_secs,
            protected_frames: response.data.metadata.video1_frames,
            watched_id: watchedContent[j].id,
            watched_mb: response.data.metadata.video2_size_in_mb,
            watched_width: response.data.metadata.video2_resolution[0],
            watched_height: response.data.metadata.video2_resolution[1],
            watched_quality: response.data.metadata.video2_quality,
            watched_duration_in_secs:
              response.data.metadata.video2_duration_in_secs,
            watched_frames: response.data.metadata.video2_frames,
            code_combination: codeCombination,
            start_frame: response.data.metadata._start_frame,
            end_frame: response.data.metadata._end_frame,
            video_similarity: response.data.similarity_percentage,
            video_model: response.data.metadata.model,
            analyzed_frames:
              response.data.metadata._end_frame -
              response.data.metadata._start_frame,
            time_to_process_in_secs:
              response.data.metadata.time_to_response_seconds,
          };

          const { error: insertError } = await this.supabase
            .getClient()
            .from('ai_results')
            .insert(resultData);

          if (insertError) {
            this.logger.error(
              `Error inserting result for combination ${codeCombination}: ${insertError.message}`,
            );
          } else {
            this.logger.log(
              `Inserted result for combination ${codeCombination}`,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error('Error in cron job', error);
    }
  }
}
