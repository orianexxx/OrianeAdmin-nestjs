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

@Injectable()
export class FramesExtractorService {
  private readonly logger = new Logger(FramesExtractorService.name);

  constructor(
    private readonly db: SupabaseService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Verifies if a given code exists in the table.
   * Returns true if the code exists, otherwise false.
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
        .single();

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
   * Extract frames by a single code.
   * This method sends a single message to SQS for the provided code.
   * The message payload includes: shortcode, platform, and frame_interval.
   * @param code
   * @returns {status: string, message: string}
   */
  async extractFramesByCode(
    code: string,
  ): Promise<{ status: string; message: string }> {
    try {
      if (!(await this.verifyCodeExists(code))) {
        throw new HttpException(
          'The code provided does not exsist in the database',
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
   * All matching rows are fetched in batches, and each row's shortcode is sent as a message
   * to the SQS queue with the platform and frame_interval parameters.
   * @param published_date
   * @returns {message: string}
   */
  async extractFramesByPublishedDate(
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
   * Rows are fetched in batches and processed immediately to avoid memory overload.
   * Each row's shortcode is sent as a message to the SQS queue with the platform and frame_interval parameters.
   * @returns {message: string}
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
   */
  async getExtractFramesByCodeProgress(shortcode: string): Promise<{
    published_at: Date;
    total: number;
    extracted: number;
    progress: number;
  }> {
    try {
      const supabase = this.db.getClient();

      // Fetch the publish date for the given shortcode
      const { data: shortcodeData, error: shortcodeError } = await supabase
        .from('insta_content')
        .select('publish_date')
        .eq('is_monitored', true)
        .eq('code', shortcode)
        .single();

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

      // The RPC returns an array with one row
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
   * @returns {total: number, extracted: number, progress: number}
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

  /*
   * Get extraction progress by published date.
   * Calculates the percentage (rounded to two decimals) of insta_content rows where:
   *   - is_watched is true,
   *   - publish_date is greater than the provided published_date,
   * which have is_extracted set to true.
   * @param published_date {Date}
   * @returns {total: number, extracted: number, progress: number}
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
}
