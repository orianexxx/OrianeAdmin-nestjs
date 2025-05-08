import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { SupabaseService } from '../../../database/supabase.service';

const BATCH_SIZE = 1000;

@Injectable()
export class FramesExtractionService {
  private readonly logger = new Logger(FramesExtractionService.name);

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
   * @param platform (default 'instagram')
   * @returns {Promise<{ status: string; message: string }>}
   */
  async extractVideosByCode(
    code: string,
    platform: string = 'instagram',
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
        platform,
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
      const queueUrl = this.configService.get<string>('AWS_SQS_FRAMES_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_FRAMES_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      // 1) Get total count of rows where is_extracted = false
      const { count, error: countError } = await supabase
        .from('insta_content')
        .select('code', { count: 'exact', head: true })
        .eq('is_downloaded', true)
        .eq('is_extracted', false);
      if (countError) {
        throw new HttpException(
          'Error fetching total count',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const totalToProcess = count ?? 0;
      if (totalToProcess === 0) {
        return {
          message: 'No new content to extract',
          total: 0,
          dispatched: 0,
        };
      }
      let totalMessagesSent = 0;
      let errorCount = 0;
      // 2) Loop in batches of BATCH_SIZE
      for (let offset = 0; offset < totalToProcess; offset += BATCH_SIZE) {
        const { data, error } = await supabase
          .from('insta_content')
          .select('code')
          .eq('is_downloaded', true)
          .eq('is_extracted', false)
          .range(offset, offset + BATCH_SIZE - 1);
        if (error) {
          throw new HttpException(
            'Error fetching content batch',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        if (data.length === 0) {
          break; // just in case the count changed mid-run
        }
        // dispatch each message in parallel, count failures
        await Promise.all(
          data.map((row) =>
            awsService
              .sendMessage({
                shortcode: row.code,
                platform: 'instagram',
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
      }
      // 3) Update the last_extraction_at timestamp
      const { error: updateError } = await supabase
        .from('global_events')
        .update({ last_extraction_at: new Date().toISOString() })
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

  /**
   * Get the extraction progress.
   * @returns {Promise<{ total: number; downloaded: number; extracted: number; progress: number }>}
   */
  async getExtractionProgress(): Promise<{
    total: number;
    downloaded: number;
    extracted: number;
    embedded: number;
    download_progress: number;
    extraction_progress: number;
    embeddings_progress: number;
  }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase.rpc('extraction_progress');
      if (error) {
        throw new HttpException(
          `Error getting extraction progress: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (!data) {
        throw new HttpException(
          `No data returned from extraction_progress function.`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const download_progress =
        Math.round((data.downloaded / data.total) * 10000) / 100;
      const extraction_progress =
        Math.round((data.extracted / data.total) * 10000) / 100;
      const embeddings_progress =
        Math.round((data.embedded / data.total) * 10000) / 100;
      return {
        total: data.total,
        downloaded: data.downloaded,
        extracted: data.extracted,
        embedded: data.embedded,
        download_progress,
        extraction_progress,
        embeddings_progress,
      };
    } catch (error) {
      this.logger.error(`Error getting extraction progress: ${error.message}`);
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
