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
import { AwsSqsService } from '../../../aws/aws.sqs.service'; // Adjust path
import { InstaContent } from '../../../entities/content.entity'; // Adjust path (assuming this is where InstaContent is)

const BATCH_SIZE_EMBED_ALL = 1000; // Renamed for clarity from original BATCH_SIZE

@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);
  private readonly imageModelId: string;
  private readonly textModelId: string; // Not used in provided methods but kept from original constructor
  private readonly embDim: number; // Not used in provided methods but kept
  private readonly region: string; // Not used in provided methods but kept
  private readonly embeddingsQueueUrl: string; // Store the queue URL

  constructor(
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
    private readonly configService: ConfigService, // Renamed from 'config'
    private readonly awsSqsService: AwsSqsService, // Inject AwsSqsService
    // AwsOsService was in original constructor but not used in provided methods.
    // If needed elsewhere, inject it: private readonly os: AwsOsService,
  ) {
    this.region = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    this.imageModelId =
      this.configService.get<string>('IMAGE_MODEL_ID') ||
      'amazon.titan-embed-image-v1';
    this.textModelId =
      this.configService.get<string>('TEXT_MODEL_ID') ||
      'amazon.titan-embed-text-v2:0';
    this.embDim = Number(this.configService.get<string>('EMB_DIM') || '1024');

    this.embeddingsQueueUrl = this.configService.get<string>(
      'AWS_SQS_EMBEDDINGS_URL',
    );
    if (!this.embeddingsQueueUrl) {
      this.logger.error(
        'Missing AWS_SQS_EMBEDDINGS_URL in environment. Embeddings SQS calls will fail.',
      );
      // Depending on how critical SQS is, you might throw an error here to prevent service startup
      // throw new Error('Missing AWS_SQS_EMBEDDINGS_URL in environment');
    }
    this.logger.log('EmbeddingsService instantiated.');
  }

  /* ───────── helpers ─────────────────────────────────────────── */

  /** Checks if the shortcode exists in `insta_content`. */
  private async codeExists(code: string): Promise<boolean> {
    try {
      const count = await this.instaContentRepository.countBy({ code });
      return count > 0;
    } catch (error: any) {
      this.logger.error(
        `Error in codeExists for code ${code}: ${error.message}`,
        error.stack,
      );
      // Depending on desired behavior, you might re-throw or return false
      throw new InternalServerErrorException(
        `Error checking existence for code ${code}.`,
      );
    }
  }

  /** Checks if this video has already been **embedded**. */
  private async alreadyEmbedded(code: string): Promise<boolean> {
    try {
      const content = await this.instaContentRepository.findOne({
        where: { code },
        select: ['isEmbedded'], // Only select the necessary field
      });
      return content?.isEmbedded === true;
    } catch (error: any) {
      this.logger.error(
        `Error in alreadyEmbedded for code ${code}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Error checking embedding status for code ${code}.`,
      );
    }
  }

  async checkEmbeddingStatus(
    code: string,
  ): Promise<{ code: string; isEmbedded: boolean; exists: boolean }> {
    try {
      if (!(await this.codeExists(code))) {
        // If you want to distinguish "not found" from "found but not embedded"
        // throw new NotFoundException(`Content with code ${code} not found.`);
        // Or return a specific status:
        return { code, isEmbedded: false, exists: false };
      }
      const isEmbedded = await this.alreadyEmbedded(code);
      return { code, isEmbedded, exists: true };
    } catch (err: any) {
      this.logger.error(
        `checkEmbeddingStatus(${code}) failed: ${err.message}`,
        err.stack,
      );
      if (err instanceof HttpException) throw err;
      throw new InternalServerErrorException(
        'An error occurred while checking embedding status.',
      );
    }
  }

  // The private sqs() helper method is no longer needed as AwsSqsService is injected
  // and pre-configured by its module for a specific queue, or its sendMessage handles the queueUrl.
  // If AwsSqsService needs a specific queueUrl for this operation different from its default,
  // we would pass this.embeddingsQueueUrl to its sendMessage method.
  // The provided AwsSqsService takes queueUrl in constructor, so the injected instance is specific.

  /* ───────── public API (1‑by‑1) ──────────────────────────────── */

  /**
   * Triggers embedding for a single video.
   * - Checks if the code exists.
   * - Skips if already embedded.
   * - Publishes `{ platform, code }` to the SQS queue.
   */
  async embedByCode(
    code: string,
    platform = 'instagram',
  ): Promise<{ status: string; message: string }> {
    try {
      if (!this.embeddingsQueueUrl) {
        // Check if queue URL was configured
        throw new InternalServerErrorException(
          'Embeddings SQS queue URL is not configured for this service.',
        );
      }

      if (!(await this.codeExists(code))) {
        throw new NotFoundException(`Content with code ${code} not found.`);
      }
      if (await this.alreadyEmbedded(code)) {
        return {
          status: 'skipped',
          message: `Content with code ${code} has already been embedded.`,
        };
      }

      // Use the injected and pre-configured AwsSqsService
      // Assumes AwsSqsService instance is configured for 'AWS_SQS_EMBEDDINGS_URL'
      // or its sendMessage method uses the URL it was constructed with.
      await this.awsSqsService.sendMessage({ platform, code });

      return {
        status: 'success',
        message: `Embedding process initiated for content code: ${code}`,
      };
    } catch (err: any) {
      this.logger.error(
        `embedByCode(${code}) failed: ${err.message}`,
        err.stack,
      );
      if (err instanceof HttpException) throw err; // Re-throw if already an HttpException
      throw new InternalServerErrorException(
        'An error occurred while trying to start the embedding process.',
      );
    }
  }

  /* ───────── public API (bulk) ────────────────────────────────── */

  /**
   * Pushes *every* still-unembedded video (that is downloaded and extracted)
   * into the SQS queue in batches.
   * Returns total rows scanned/eligible and successfully dispatched.
   */
  async embedAll(): Promise<{
    totalEligible: number; // Renamed from 'total' for clarity
    dispatched: number;
    message: string;
  }> {
    if (!this.embeddingsQueueUrl) {
      // Check if queue URL was configured
      throw new InternalServerErrorException(
        'Embeddings SQS queue URL is not configured for this service.',
      );
    }

    const commonConditions: FindOptionsWhere<InstaContent> = {
      isDownloaded: true,
      isExtracted: true,
      isEmbedded: false,
    };

    let totalEligible = 0;
    try {
      totalEligible = await this.instaContentRepository.count({
        where: commonConditions,
      });
    } catch (countError: any) {
      this.logger.error(
        `embedAll: Failed to count unembedded content: ${countError.message}`,
        countError.stack,
      );
      throw new InternalServerErrorException(
        'Failed to count content for embedding.',
      );
    }

    if (totalEligible === 0) {
      return {
        totalEligible: 0,
        dispatched: 0,
        message: 'No new content to embed.',
      };
    }

    this.logger.log(
      `embedAll: Found ${totalEligible} items eligible for embedding.`,
    );
    let dispatchedCount = 0;
    let itemsProcessedInLoop = 0; // Tracks items fetched by the loop

    // Loop in batches
    for (let offset = 0; ; offset += BATCH_SIZE_EMBED_ALL) {
      let batchData: InstaContent[];
      try {
        batchData = await this.instaContentRepository.find({
          where: commonConditions,
          select: ['code'], // Only need the code
          order: { createdAt: 'ASC' }, // Consistent order for pagination
          skip: offset,
          take: BATCH_SIZE_EMBED_ALL,
        });
      } catch (error: any) {
        this.logger.error(
          `embedAll: Database query failed at offset ${offset}: ${error.message}`,
          error.stack,
        );
        // Decide if one failed DB batch stops the whole process
        throw new InternalServerErrorException(
          'Database query failed during batch processing for embedAll.',
        );
      }

      if (batchData.length === 0) {
        this.logger.log(
          `embedAll: No more items found at offset ${offset}. Loop finished.`,
        );
        break; // Nothing left, or totalEligible was an estimate and we've processed all available
      }
      itemsProcessedInLoop += batchData.length;

      // Dispatch SQS messages for the current batch
      // Promise.all can be used, but be mindful of potential SQS rate limits
      // and error handling for individual messages.
      const dispatchPromises = batchData.map(async (row) => {
        try {
          // Use the injected and pre-configured AwsSqsService
          await this.awsSqsService.sendMessage({
            platform: 'instagram', // Assuming platform is always instagram here
            code: row.code,
          });
          return true; // Mark as success
        } catch (err: any) {
          this.logger.error(
            `embedAll: Failed SQS send for ${row.code}: ${err.message}`,
            err.stack,
          );
          return false; // Mark as failure
        }
      });

      const results = await Promise.all(dispatchPromises);
      dispatchedCount += results.filter((success) => success).length;

      if (
        offset + BATCH_SIZE_EMBED_ALL >= totalEligible &&
        batchData.length < BATCH_SIZE_EMBED_ALL
      ) {
        // This condition helps break if we've processed roughly the total eligible
        // and the last fetched batch was smaller than BATCH_SIZE_EMBED_ALL,
        // indicating it was the final batch.
        this.logger.log(
          `embedAll: Processed up to estimated total or last batch was small. Items fetched in loop: ${itemsProcessedInLoop}`,
        );
        break;
      }
      if (itemsProcessedInLoop >= totalEligible && totalEligible > 0) {
        // Safety break if we somehow processed more than initially counted or reached the count
        this.logger.log(
          `embedAll: Processed items count reached or exceeded initial totalEligible. Items fetched in loop: ${itemsProcessedInLoop}`,
        );
        break;
      }
    }

    return {
      totalEligible: totalEligible, // The initial count of eligible items
      dispatched: dispatchedCount,
      message: `Embedding SQS messages queued for ${dispatchedCount} out of ${itemsProcessedInLoop} fetched videos (initial eligible count: ${totalEligible}).`,
    };
  }
}
