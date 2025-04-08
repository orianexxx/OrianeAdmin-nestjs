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

const FRAMES_PER_SECOND = 1;
const BATCH_SIZE = 1000;
const MAX_REPEATS = 10;

@Injectable()
export class FramesExtractorService {
  private readonly logger = new Logger(FramesExtractorService.name);
  // State to keep track of processed count and repeats per shortcode.
  private progressState: {
    [shortcode: string]: { processed: number; repeats: number };
  } = {};

  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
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
  async extractFramesByCode(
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
  async extractFramesByPublishedDate(
    published_date: string,
  ): Promise<{ message: string }> {
    try {
      const supabase = this.db.getClient();
      const codes: string[] = [];
      await supabase
        .from('ai_jobs')
        .update({ is_extracting: true })
        .eq('published_date', published_date);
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
        if (data.length < BATCH_SIZE) {
          break;
        }
        offset += BATCH_SIZE;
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
  async extractAllFrames(): Promise<{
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
   * In addition, the progress state is updated using a separate helper function.
   * @param shortcode
   * @returns {Promise<{ published_at: Date; total: number; extracted: number; progress: number }>}
   */
  async getExtractFramesByCodeProgress(shortcode: string): Promise<{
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
      await this.handleProgressState(shortcode, extracted);
      return {
        published_at: shortcodeData.publish_date,
        total,
        extracted,
        progress,
      };
    } catch (error) {
      this.logger.error(
        `Error getting watched content statistics with progress: ${error.message}`,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get watched content statistics with progress: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Get overall extraction progress.
   * Calculates the percentage (rounded to two decimals) of insta_content rows that have been extracted.
   * @returns {Promise<{ total: number; extracted: number; progress: number }>}
   */
  async getExtractAllFramesProgress(): Promise<{
    total: number;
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
        total > 0 ? Math.round((extracted / total) * 100 * 100) / 100 : 0;
      return { total, extracted, progress };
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
   * Returns the progress state of the extraction for a given shortcode.
   * @param shortcode
   * @returns {Promise<{ processed: number; repeats: number }>}
   */
  async getExtractFramesByCodeState(
    shortcode: string,
  ): Promise<{ state: string }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('ai_jobs')
        .select('is_extracting')
        .eq('monitored_video', shortcode)
        .maybeSingle();
      if (error) {
        throw new HttpException(
          `Error fetching progress state for ${shortcode}: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return { state: data.is_extracting ? 'RUNNING' : 'FINISHED' };
    } catch (error) {
      this.logger.error(
        `Error fetching progress state for ${shortcode}: ${error.message}`,
      );
      throw new HttpException(
        `Error fetching progress state for ${shortcode}: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /*
   * Get extraction progress by published date.
   * Calculates the percentage (rounded to two decimals) of insta_content rows where:
   *   - is_watched is true,
   *   - publish_date is greater than the provided published_date,
   * which have is_extracted set to true.
   * @param published_date
   * @returns {Promise<{ total: number; extracted: number; progress: number }>}
   */
  async getExtractFramesByPublishedDateProgress(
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
   * Helper method to update the internal progress state for a shortcode.
   * - If the shortcode is not in the state, it creates it.
   * - If the processed value hasn't changed, it increments the repeats.
   * - If the processed value has changed, it updates the table (if needed) and resets repeats.
   * @param shortcode The shortcode to update.
   * @param extracted The new processed (extracted) value.
   * @returns {Promise<void>}
   */
  private async handleProgressState(
    shortcode: string,
    extracted: number,
  ): Promise<void> {
    if (!this.progressState[shortcode]) {
      // Initialize state if it does not exist.
      this.progressState[shortcode] = { processed: extracted, repeats: 0 };
    } else {
      const state = this.progressState[shortcode];
      if (state.processed === extracted) {
        // The processed value hasn't changed, so increase repeats.
        state.repeats += 1;
        if (state.repeats >= MAX_REPEATS) {
          // When repeats reach or exceed MAX_REPEATS, update the table status.
          await this.updateExtractionStatus(shortcode, state);
        }
      } else {
        // If processed value has changed, update the table if we had repeats > 0,
        // then reset repeats to 0 and update the processed count.
        if (state.repeats > 0) {
          await this.updateExtractionStatus(shortcode, state);
        }
        this.progressState[shortcode] = { processed: extracted, repeats: 0 };
        // Update the table status since we reset the repeats.
        await this.updateExtractionStatus(
          shortcode,
          this.progressState[shortcode],
        );
      }
    }
  }

  /**
   * Helper method to update the extraction status in the table.
   * Replace the body of this function with your actual table update logic.
   * @param shortcode The shortcode to update.
   * @param state The current state { processed, repeats }.
   * @returns {Promise<void>}
   */
  private async updateExtractionStatus(
    shortcode: string,
    state: { processed: number; repeats: number },
  ): Promise<void> {
    this.logger.log(
      `Updating extraction status for ${shortcode}: processed=${state.processed}, repeats=${state.repeats}`,
    );
    const supabase = this.db.getClient();
    if (state.repeats >= MAX_REPEATS) {
      await supabase
        .from('ai_jobs')
        .update({ is_extracting: false })
        .eq('monitored_video', shortcode);
    } else {
      await supabase
        .from('ai_jobs')
        .update({ is_extracting: true })
        .eq('monitored_video', shortcode);
    }
  }
}
