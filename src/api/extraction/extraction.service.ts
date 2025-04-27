import {
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { SupabaseService } from '../../database/supabase.service';
import { VideosExtractionStateCron } from '../../tasks/ai-jobs/extraction.cron';

const FRAMES_PER_SECOND = 1;
const BATCH_SIZE = 1000;

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);

  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
    private readonly extractionStateCron: VideosExtractionStateCron,
  ) {}

  /**
   * Verifies if a given code exists in the table.
   * Returns true if the code exists, otherwise false.
   * @param code
   * @returns {boolean}
   */
  async verifyCodeExists(code: string): Promise<boolean> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
        .select('code')
        .eq('code', code)
        .maybeSingle();

      if (error) {
        this.logger.error(
          `Error verifying existence for code ${code}: ${error.message}`,
        );
        throw new HttpException(
          'Error verifying code existence',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return data !== null;
    } catch (error) {
      this.logger.error(
        `Exception verifying code existence for code ${code}: ${error.message}`,
      );
      throw new HttpException(
        'Error verifying code existence',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Verify if a given code has already been extracted.
   * Returns true if is_extracted is true for the given code, false otherwise.
   * @param code
   * @returns {boolean}
   */
  async verifyExtractionByCode(code: string): Promise<boolean> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
        .select('is_extracted')
        .eq('code', code)
        .maybeSingle();

      if (error) {
        this.logger.error(
          `Error verifying extraction for code ${code}: ${error.message}`,
        );
        throw new HttpException(
          'Error verifying extraction status',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return data?.is_extracted === true;
    } catch (error) {
      this.logger.error(
        `Exception during verification for code ${code}: ${error.message}`,
      );
      throw new HttpException(
        'Error verifying extraction status',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Extract frames by a maybeSingle code.
   * This method sends a maybeSingle message to SQS for the provided code.
   * @param code
   * @returns {Promise<{ status: string; message: string }>}
   */
  async extractVideosByCode(
    code: string,
  ): Promise<{ status: string; message: string }> {
    try {
      if (!(await this.verifyCodeExists(code))) {
        throw new HttpException(
          'The code provided does not exist in the database',
          HttpStatus.NOT_FOUND,
        );
      }
      const queueUrl = this.configService.get<string>('AWS_SQS_FRAMES_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_FRAMES_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      await awsService.sendMessage({
        shortcode: code,
        platform: 'instagram',
        frame_interval: FRAMES_PER_SECOND,
      });
      return {
        status: 'success',
        message: `Extraction started for code: ${code}`,
      };
    } catch (error) {
      this.logger.error(
        `Error extracting frames for code ${code}: ${error.message}`,
      );
      throw new HttpException(
        'Error extracting frames by code',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Extract frames by published date.
   * Retrieves all insta_content rows where:
   *   - is_watched is true,
   *   - is_extracted is false,
   *   - publish_date is greater than the provided published_date.
   * @param published_date
   * @returns {Promise<{ message: string }>}
   */
  async extractVideosByPublishedDate(
    published_date: string,
  ): Promise<{ message: string }> {
    try {
      const supabase = this.db.getClient();
      const codes: string[] = [];
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from('insta_content')
          .select('code')
          .eq('is_watched', true)
          .eq('is_extracted', false)
          .gt('publish_date', published_date)
          .range(offset, offset + BATCH_SIZE - 1);
        if (error) {
          throw new HttpException(
            'Error fetching content',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        codes.push(...data.map((c) => c.code));
        if (data?.length < BATCH_SIZE) {
          break;
        }
        offset += BATCH_SIZE;
      }

      if (codes?.length > 0) {
        const { error: updateError } = await supabase
          .from('insta_content')
          .update({ is_extracted: true })
          .in('code', codes);

        if (updateError) {
          this.logger.error(
            `Error updating extraction state: ${updateError.message}`,
          );
        }
      }

      const queueUrl = this.configService.get<string>(
        'AWS_SQS_FRAMES_BULK_URL',
      );
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_FRAMES_BULK_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      await Promise.all(
        codes.map((code) =>
          awsService
            .sendMessage({
              shortcode: code,
              platform: 'instagram',
              frame_interval: FRAMES_PER_SECOND,
            })
            .catch((err) => {
              this.logger.error(
                `Failed to send message for ${code}: ${err.message}`,
              );
            }),
        ),
      );
      return {
        message: `Extraction started for ${codes.length} content(s) published after ${published_date}`,
      };
    } catch (error) {
      this.logger.error(
        `Error extracting frames by published date: ${error.message}`,
      );
      throw new HttpException(
        'Error extracting frames by published date',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Extract all frames.
   * Retrieves all insta_content rows where:
   *   - is_extracted is false.
   * @returns {Promise<{ message: string; total: number; dispatched: number }>}
   */
  async extractAllVideos(): Promise<{
    message: string;
    total: number;
    dispatched: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const queueUrl = this.configService.get<string>(
        'AWS_SQS_FRAMES_BULK_URL',
      );
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_FRAMES_BULK_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      let totalMessagesSent = 0;
      let offset = 0;
      let errorCount = 0;
      while (true) {
        const { data, error } = await supabase
          .from('insta_content')
          .select('code')
          .eq('is_extracted', false)
          .range(offset, offset + BATCH_SIZE - 1);
        if (error) {
          throw new HttpException(
            'Error fetching content',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        if (data.length === 0) {
          break;
        }
        await Promise.all(
          data.map((row) =>
            awsService
              .sendMessage({
                shortcode: row.code,
                platform: 'instagram',
                frame_interval: FRAMES_PER_SECOND,
              })
              .catch((err) => {
                this.logger.error(
                  `Failed to send message for ${row.code}: ${err.message}`,
                );
                errorCount++;
              }),
          ),
        );
        totalMessagesSent += data.length;
        if (data.length < BATCH_SIZE) {
          break;
        }
        offset += BATCH_SIZE;
      }
      const { error: updateError } = await supabase
        .from('global_events')
        .update({
          last_extraction_at: new Date().toISOString(),
        })
        .eq('id', 0);
      if (updateError) {
        this.logger.error(
          `Error updating last extraction timestamp: ${updateError.message}`,
        );
      }
      return {
        message: `Extraction started for ${totalMessagesSent} content(s)`,
        total: totalMessagesSent,
        dispatched: totalMessagesSent - errorCount,
      };
    } catch (error) {
      this.logger.error(`Error extracting all frames: ${error.message}`);
      throw new HttpException(
        'Error extracting all frames',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Get watched videos stats and extraction progress by shortcode.
   * Returns the published_at date, total watched videos, total extracted videos,
   * and progress percentage (extracted/total * 100 rounded to two decimals).
   * @param shortcode
   * @returns {Promise<{ published_at: Date; total: number; extracted: number; progress: number }>}
   */
  async getExtractVideosByCodeProgress(shortcode: string): Promise<{
    published_at: Date;
    total: number;
    extracted: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const { data: shortcodeData, error: shortcodeError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('is_monitored', true)
        .eq('code', shortcode)
        .maybeSingle();

      if (shortcodeError) {
        throw new HttpException(
          `Error fetching shortcode creation date: ${shortcodeError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (!shortcodeData) {
        throw new NotFoundException(`Shortcode ${shortcode} not found`);
      }

      const isoPublishDate = new Date(shortcodeData.publish_date).toISOString();
      const { data, error } = await supabase.rpc(
        'get_watched_and_extracted_stats',
        {
          p_date: isoPublishDate,
        },
      );

      if (error) {
        throw new HttpException(
          `Error counting videos: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const stats = data && data[0] ? data[0] : { total: 0, extracted: 0 };
      const total = stats.total || 0;
      const extracted = stats.extracted || 0;
      const progress =
        total > 0 ? Math.round((extracted / total) * 10000) / 100 : 0;

      return {
        published_at: shortcodeData.publish_date,
        total,
        extracted,
        progress,
      };
    } catch (error) {
      this.logger.error(`Error getting extraction progress: ${error.message}`);
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get extraction progress: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Get overall extraction progress.
   * Calculates the percentage (rounded to two decimals) of insta_content rows that have been extracted.
   * @returns {Promise<{ total: number; extracted: number; not_downloaded: number; progress: number }>}
   */
  async getExtractAllVideosProgress(): Promise<{
    total: number;
    downloaded: number;
    extracted: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const { count: total, error: totalError } = await supabase
        .from('insta_content')
        .select('id', { count: 'exact', head: true });
      if (totalError) {
        throw new HttpException(
          'Error fetching total content',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const { count: downloaded, error: downloadedError } = await supabase
        .from('insta_content')
        .select('id', { count: 'exact', head: true })
        .eq('is_downloaded', true);
      if (downloadedError) {
        throw new HttpException(
          'Error fetching downloaded content',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const { count: extracted, error: extractedError } = await supabase
        .from('insta_content')
        .select('id', { count: 'exact', head: true })
        .eq('is_extracted', true);
      if (extractedError) {
        throw new HttpException(
          'Error fetching extracted content',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const progress =
        total > 0
          ? Math.round(
              ((extracted + (total - downloaded)) / total) * 100 * 100,
            ) / 100
          : 0;
      return {
        total,
        downloaded,
        extracted,
        progress,
      };
    } catch (error) {
      this.logger.error(
        `Error getting overall extraction progress: ${error.message}`,
      );
      throw new HttpException(
        'Error getting overall extraction progress',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Gets the current state and in-memory progress from the cron service
   */
  async getExtractionState(code: string): Promise<{
    state: string;
    inMemoryProgress?: { total: number; extracted: number; repeats: number };
  }> {
    try {
      const supabase = this.db.getClient();

      // First check if the video exists and is monitored
      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('is_extracted')
        .eq('code', code)
        .eq('is_monitored', true)
        .maybeSingle();

      if (videoError) {
        throw new HttpException(
          `Error fetching video data: ${videoError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (!videoData) {
        throw new NotFoundException(
          `Video with code ${code} not found or not monitored`,
        );
      }

      // Get the in-memory progress from the cron
      const inMemoryProgress =
        this.extractionStateCron.getExtractionProgressFromMemory(code);

      return {
        state: videoData.is_extracted ? 'FINISHED' : 'RUNNING',
        inMemoryProgress: inMemoryProgress
          ? {
              total: inMemoryProgress.total,
              extracted: inMemoryProgress.extracted,
              repeats: inMemoryProgress.repeats,
            }
          : undefined,
      };
    } catch (error) {
      this.logger.error(
        `Error getting extraction state for ${code}: ${error.message}`,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Error getting extraction state: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Gets the full progress history from the cron service
   * @param code
   * @returns {Promise<{ total: number; extracted: number; progress: number }>}
   */
  async getExtractionProgressHistory(code: string): Promise<{
    total: number;
    extracted: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();

      // First check if the video exists and is monitored
      const { data: videoData, error: videoError } = await supabase
        .from('insta_content')
        .select('code, publish_date')
        .eq('code', code)
        .eq('is_monitored', true)
        .maybeSingle();

      if (videoError) {
        throw new HttpException(
          `Error fetching video data: ${videoError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (!videoData) {
        throw new NotFoundException(
          `Video with code ${code} not found or not monitored`,
        );
      }

      // Check progress history from the cron
      let progressHistory =
        this.extractionStateCron.getExtractionProgressHistory(code);

      let total = 0;
      let extracted = 0;

      // If no history exists or history is invalid, fetch from DB and update cron
      if (
        !progressHistory?.length ||
        !progressHistory[0].total ||
        !progressHistory[0].extracted
      ) {
        const isoPublishDate = new Date(videoData.publish_date).toISOString();
        const { data: stats, error: statsError } = await supabase.rpc(
          'get_watched_and_extracted_stats',
          {
            p_date: isoPublishDate,
          },
        );

        if (statsError) {
          throw new HttpException(
            `Error getting stats: ${statsError.message}`,
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        const currentStats = stats?.[0] || { total: 0, extracted: 0 };
        total = currentStats.total || 0;
        extracted = currentStats.extracted || 0;

        // Update the progress history in the cron manually
        this.extractionStateCron.setExtractionProgressHistory(code, [
          { total, extracted },
        ]);

        progressHistory = [{ total, extracted, repeats: 0 }];
      } else {
        // Use existing history
        total = progressHistory[0].total;
        extracted = progressHistory[0].extracted;
      }

      const progress =
        total > 0 ? Math.round((extracted / total) * 10000) / 100 : 0;

      return {
        total,
        extracted,
        progress,
      };
    } catch (error) {
      this.logger.error(
        `Error getting extraction progress history for ${code}: ${error.message}`,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Error getting extraction progress history: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Returns the progress state of the extraction for a given shortcode.
   * @param shortcode
   * @returns {Promise<{ state: string }>}
   */
  async getExtractVideosByCodeState(
    shortcode: string,
  ): Promise<{ state: string }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
        .select('is_extracted')
        .eq('code', shortcode)
        .maybeSingle();

      if (error) {
        throw new HttpException(
          `Error fetching state for ${shortcode}: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return { state: data.is_extracted ? 'RUNNING' : 'FINISHED' };
    } catch (error) {
      this.logger.error(
        `Error fetching state for ${shortcode}: ${error.message}`,
      );
      throw new HttpException(
        `Error fetching state for ${shortcode}: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get extraction progress by published date.
   * Calculates the percentage (rounded to two decimals) of insta_content rows where:
   *   - is_watched is true,
   *   - publish_date is greater than the provided published_date,
   * which have is_extracted set to true.
   * @param published_date
   * @returns {Promise<{ total: number; extracted: number; progress: number }>}
   */
  async getExtractVideosByPublishedDateProgress(
    published_date: Date,
  ): Promise<{ total: number; extracted: number; progress: number }> {
    try {
      const supabase = this.db.getClient();
      const { count: total, error: totalError } = await supabase
        .from('insta_content')
        .select('id', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gt('publish_date', published_date);

      if (totalError) {
        throw new HttpException(
          'Error fetching total content',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const { count: extracted, error: extractedError } = await supabase
        .from('insta_content')
        .select('id', { count: 'exact', head: true })
        .eq('is_watched', true)
        .gt('publish_date', published_date)
        .eq('is_extracted', true);

      if (extractedError) {
        throw new HttpException(
          'Error fetching extracted content',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const progress =
        total > 0 ? Math.round((extracted / total) * 100 * 100) / 100 : 0;

      return { total, extracted, progress };
    } catch (error) {
      this.logger.error(
        `Error getting progress by published date: ${error.message}`,
      );
      throw new HttpException(
        'Error getting extraction progress by published date',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Gets the last extraction timestamp
   */
  async getLastExtractionTimestamp(): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('global_events')
      .select('last_extraction_at')
      .eq('id', 0)
      .single();
    if (error) {
      throw new HttpException(
        'Failed to get last extraction timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data?.last_extraction_at || null;
  }
}
