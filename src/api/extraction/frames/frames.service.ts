import {
  Injectable,
  HttpException,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { InstaContent } from '../../../entities/content.entity';
import { GlobalEvent } from '../../../entities/global-events.entity';
import { DatabaseService } from '../../../database/database.service';

const BATCH_SIZE_FRAMES_EXTRACTION = 1000;

@Injectable()
export class FramesExtractionService {
  private readonly logger = new Logger(FramesExtractionService.name);
  private readonly GLOBAL_EVENT_ID = 0;

  constructor(
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
    @InjectRepository(GlobalEvent)
    private readonly globalEventRepository: Repository<GlobalEvent>,
    private readonly configService: ConfigService,
    private readonly awsSqsService: AwsSqsService,
    private readonly databaseService: DatabaseService,
  ) {
    this.logger.log('FramesExtractionService instantiated.');
  }

  /**
   * Verifies if a given code exists in the insta_content table.
   * @param code The code to verify.
   * @returns {Promise<boolean>} True if the code exists, otherwise false.
   */
  async verifyCodeExists(code: string): Promise<boolean> {
    try {
      const count = await this.instaContentRepository.countBy({ code });
      return count > 0;
    } catch (error: any) {
      this.logger.error(
        `Error verifying existence for code ${code}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Error verifying code existence for ${code}.`,
      );
    }
  }

  /**
   * Verifies if frames for a given code have already been extracted.
   * @param code The code to verify.
   * @returns {Promise<boolean>} True if isExtracted is true, false otherwise.
   */
  async verifyExtractionByCode(code: string): Promise<boolean> {
    try {
      const content = await this.instaContentRepository.findOne({
        where: { code },
        select: ['isExtracted'],
      });
      if (!content) {
        this.logger.warn(
          `verifyExtractionByCode: Content with code ${code} not found.`,
        );
        return false;
      }
      return content.isExtracted === true;
    } catch (error: any) {
      this.logger.error(
        `Error verifying extraction for code ${code}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Error verifying extraction status for ${code}.`,
      );
    }
  }

  /**
   * Triggers frame extraction for a single video code by sending a message to SQS.
   * @param code The video code.
   * @param platform The platform (defaults to 'instagram').
   * @returns {Promise<{ status: string; message: string }>} Status of the operation.
   */
  async extractFramesByCode(
    code: string,
    platform: string = 'instagram',
  ): Promise<{ status: string; message: string }> {
    try {
      if (!(await this.verifyCodeExists(code))) {
        throw new NotFoundException(
          `Content with code ${code} does not exist in the database.`,
        );
      }
      // TODO: Optionally, check if already extracted and return a specific message
      // if (await this.verifyExtractionByCode(code)) {
      //   return { status: 'skipped', message: `Frames for code ${code} already extracted.`};
      // }

      const queueUrl = this.configService.get<string>('AWS_SQS_FRAMES_URL');
      if (!queueUrl) {
        this.logger.error(
          'Missing AWS_SQS_FRAMES_URL in environment for extractFramesByCode.',
        );
        throw new InternalServerErrorException(
          'SQS frames queue URL is not configured.',
        );
      }
      await this.awsSqsService.sendMessage({ shortcode: code, platform });
      return {
        status: 'success',
        message: `Frame extraction process initiated for code: ${code}`,
      };
    } catch (error: any) {
      this.logger.error(
        `Error initiating frame extraction for code ${code}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        'Error initiating frame extraction by code.',
      );
    }
  }

  /**
   * Triggers frame extraction for all content where is_extracted is false and is_downloaded is true.
   * @returns {Promise<{ message: string; totalEligible: number; dispatched: number }>}
   */
  async extractAllFrames(): Promise<{
    message: string;
    totalEligible: number;
    dispatched: number;
  }> {
    const queueUrl = this.configService.get<string>('AWS_SQS_FRAMES_URL');
    if (!queueUrl) {
      this.logger.error(
        'Missing AWS_SQS_FRAMES_URL in environment for extractAllFrames.',
      );
      throw new InternalServerErrorException(
        'SQS frames queue URL is not configured.',
      );
    }

    const commonConditions: FindOptionsWhere<InstaContent> = {
      isDownloaded: true,
      isExtracted: false,
    };

    let totalEligible = 0;
    try {
      totalEligible = await this.instaContentRepository.count({
        where: commonConditions,
      });
    } catch (countError: any) {
      this.logger.error(
        `extractAllFrames: Failed to count eligible content: ${countError.message}`,
        countError.stack,
      );
      throw new InternalServerErrorException(
        'Failed to count content for frame extraction.',
      );
    }

    if (totalEligible === 0) {
      return {
        message: 'No new content to extract frames from.',
        totalEligible: 0,
        dispatched: 0,
      };
    }

    this.logger.log(
      `extractAllFrames: Found ${totalEligible} items eligible for frame extraction.`,
    );
    let successfullyDispatchedCount = 0;
    let itemsFetchedForDispatch = 0;

    for (let offset = 0; ; offset += BATCH_SIZE_FRAMES_EXTRACTION) {
      let batchData: InstaContent[];
      try {
        batchData = await this.instaContentRepository.find({
          where: commonConditions,
          select: ['code'],
          order: { createdAt: 'ASC' },
          skip: offset,
          take: BATCH_SIZE_FRAMES_EXTRACTION,
        });
      } catch (error: any) {
        this.logger.error(
          `extractAllFrames: Database query for batch failed at offset ${offset}: ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          'Database query failed during batch processing for extractAllFrames.',
        );
      }

      if (batchData.length === 0) {
        this.logger.log(
          `extractAllFrames: No more items found at offset ${offset}. Loop finished.`,
        );
        break;
      }
      itemsFetchedForDispatch += batchData.length;

      const dispatchPromises = batchData.map(async (row) => {
        try {
          await this.awsSqsService.sendMessage({
            shortcode: row.code,
            platform: 'instagram',
          });
          return true;
        } catch (err: any) {
          this.logger.error(
            `extractAllFrames: Failed SQS send for ${row.code}: ${err.message}`,
            err.stack,
          );
          return false;
        }
      });

      const results = await Promise.all(dispatchPromises);
      successfullyDispatchedCount += results.filter(
        (success) => success,
      ).length;

      if (itemsFetchedForDispatch >= totalEligible) {
        this.logger.log(
          `extractAllFrames: Processed items count reached or exceeded initial totalEligible. Items fetched: ${itemsFetchedForDispatch}`,
        );
        break;
      }
    }

    try {
      await this.updateLastExtractionTimestamp();
    } catch (tsError: any) {
      this.logger.error(
        `extractAllFrames: Failed to update last_extraction_at timestamp, but dispatching might have proceeded: ${tsError.message}`,
      );
    }

    return {
      message: `Frame extraction SQS messages queued for ${successfullyDispatchedCount} out of ${itemsFetchedForDispatch} fetched content items (initial eligible: ${totalEligible}).`,
      totalEligible: totalEligible,
      dispatched: successfullyDispatchedCount,
    };
  }

  /**
   * Gets the progress of frame extraction, download, and embedding.
   * @returns {Promise<object>} Progress statistics.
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
      const result = await this.databaseService.executeQuery(
        'SELECT total, downloaded, extracted, embedded FROM extraction_progress()',
        [],
      );
      if (result && result.length > 0) {
        const data = result[0];
        if (
          data.total === undefined ||
          data.downloaded === undefined ||
          data.extracted === undefined ||
          data.embedded === undefined
        ) {
          this.logger.error(
            'RPC extraction_progress returned unexpected data structure:',
            data,
          );
          throw new InternalServerErrorException(
            'Extraction progress RPC returned invalid data.',
          );
        }

        const calculatePercentage = (value: number, total: number) =>
          total > 0 ? parseFloat(((value / total) * 100).toFixed(2)) : 0;

        return {
          total: data.total,
          downloaded: data.downloaded,
          extracted: data.extracted,
          embedded: data.embedded,
          download_progress: calculatePercentage(data.downloaded, data.total),
          extraction_progress: calculatePercentage(data.extracted, data.total),
          embeddings_progress: calculatePercentage(data.embedded, data.total),
        };
      }
      this.logger.warn('RPC extraction_progress returned no data.');
      throw new InternalServerErrorException(
        'No data returned from extraction progress function.',
      );
    } catch (error: any) {
      this.logger.error(
        `Error calling extraction_progress RPC: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        'Failed to get extraction progress.',
      );
    }
  }

  /**
   * Gets the last extraction timestamp from global_events.
   * @returns {Promise<string | null>} ISO string of the timestamp or null.
   */
  async getLastExtractionTimestamp(): Promise<string | null> {
    try {
      const globalEvent = await this.globalEventRepository.findOneBy({
        id: this.GLOBAL_EVENT_ID,
      });
      if (!globalEvent?.lastExtractionAt) {
        this.logger.warn(
          'Last extraction timestamp not found in global_events or is null.',
        );
        return null;
      }
      return globalEvent.lastExtractionAt.toISOString();
    } catch (error: any) {
      this.logger.error(
        `Failed to get last extraction timestamp: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to get last extraction timestamp.',
      );
    }
  }

  /**
   * Updates the last_extraction_at timestamp in the global_events table.
   */
  private async updateLastExtractionTimestamp(): Promise<void> {
    try {
      let globalEvent = await this.globalEventRepository.findOneBy({
        id: this.GLOBAL_EVENT_ID,
      });
      const now = new Date();

      if (!globalEvent) {
        this.logger.log(
          `Global event for last_extraction_at (ID ${this.GLOBAL_EVENT_ID}) not found, creating new one.`,
        );
        globalEvent = this.globalEventRepository.create({
          id: this.GLOBAL_EVENT_ID,
          lastExtractionAt: now,
        });
      } else {
        globalEvent.lastExtractionAt = now;
      }

      await this.globalEventRepository.save(globalEvent);
      this.logger.log(
        `Successfully updated last_extraction_at timestamp to ${now.toISOString()}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to update last_extraction_at timestamp: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to update last extraction timestamp.',
      );
    }
  }
}
