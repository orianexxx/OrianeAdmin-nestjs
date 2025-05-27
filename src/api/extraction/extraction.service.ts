import {
  Injectable,
  HttpException,
  Logger,
  InternalServerErrorException,
  // NotFoundException,
  Inject,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { InstaContent } from '../../entities/content.entity';
import { GlobalEvent } from '../../entities/global-events.entity';
import { DatabaseService } from '../../database/database.service';
import { SQS_EMBEDDINGS_SERVICE, SQS_FRAMES_SERVICE } from 'src/aws/aws.module';

// const BATCH_SIZE_EMBED_ALL = 1000;
// const BATCH_SIZE_FRAMES_EXTRACTION = 1000;

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);
  private readonly GLOBAL_EVENT_ID = 0;

  constructor(
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
    @InjectRepository(GlobalEvent)
    private readonly globalEventRepository: Repository<GlobalEvent>,
    @Inject(SQS_EMBEDDINGS_SERVICE)
    private readonly embeddingsSqsService: AwsSqsService,
    @Inject(SQS_FRAMES_SERVICE)
    private readonly framesSqsService: AwsSqsService,
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {
    // this.region = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    // this.imageModelId =
    //   this.configService.get<string>('IMAGE_MODEL_ID') ||
    //   'amazon.titan-embed-image-v1';
    // this.textModelId =
    //   this.configService.get<string>('TEXT_MODEL_ID') ||
    //   'amazon.titan-embed-text-v2:0';
    // this.embDim = Number(this.configService.get<string>('EMB_DIM') || '1024');

    this.logger.log('ExtractionService instantiated.');
  }

  /* ───────── Common Helpers ─────────────────────────────────────────── */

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
      throw new InternalServerErrorException(
        `Error checking existence for code ${code}.`,
      );
    }
  }

  /* ───────── Embeddings Methods ─────────────────────────────────────── */

  /** Checks if this video has already been **embedded**. */
  private async alreadyEmbedded(code: string): Promise<boolean> {
    try {
      const content = await this.instaContentRepository.findOne({
        where: { code },
        select: ['isEmbedded'],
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

  // TODO: Change SQS messages for AWS Batch calls

  // async embedByCode(
  //   code: string,
  //   platform = 'instagram',
  // ): Promise<{ status: string; message: string }> {
  //   try {
  //     if (!this.embeddingsQueueUrl) {
  //       throw new InternalServerErrorException(
  //         'Embeddings SQS queue URL is not configured for this service.',
  //       );
  //     }

  //     if (!(await this.codeExists(code))) {
  //       throw new NotFoundException(`Content with code ${code} not found.`);
  //     }
  //     if (await this.alreadyEmbedded(code)) {
  //       return {
  //         status: 'skipped',
  //         message: `Content with code ${code} has already been embedded.`,
  //       };
  //     }
  //     await this.embeddingsSqsService.sendMessage({ platform, code });

  //     return {
  //       status: 'success',
  //       message: `Embedding process initiated for content code: ${code}`,
  //     };
  //   } catch (err: any) {
  //     this.logger.error(
  //       `embedByCode(${code}) failed: ${err.message}`,
  //       err.stack,
  //     );
  //     if (err instanceof HttpException) throw err;
  //     throw new InternalServerErrorException(
  //       'An error occurred while trying to start the embedding process.',
  //     );
  //   }
  // }

  // TODO: Change SQS messages for AWS Batch calls

  // async embedAll(): Promise<{
  //   totalEligible: number;
  //   dispatched: number;
  //   message: string;
  // }> {
  //   if (!this.embeddingsQueueUrl) {
  //     throw new InternalServerErrorException(
  //       'Embeddings SQS queue URL is not configured for this service.',
  //     );
  //   }

  //   const commonConditions: FindOptionsWhere<InstaContent> = {
  //     isDownloaded: true,
  //     isExtracted: true,
  //     isEmbedded: false,
  //   };

  //   let totalEligible = 0;
  //   try {
  //     totalEligible = await this.instaContentRepository.count({
  //       where: commonConditions,
  //     });
  //   } catch (countError: any) {
  //     this.logger.error(
  //       `embedAll: Failed to count unembedded content: ${countError.message}`,
  //       countError.stack,
  //     );
  //     throw new InternalServerErrorException(
  //       'Failed to count content for embedding.',
  //     );
  //   }

  //   if (totalEligible === 0) {
  //     return {
  //       totalEligible: 0,
  //       dispatched: 0,
  //       message: 'No new content to embed.',
  //     };
  //   }

  //   this.logger.log(
  //     `embedAll: Found ${totalEligible} items eligible for embedding.`,
  //   );
  //   let dispatchedCount = 0;
  //   let itemsProcessedInLoop = 0;

  //   for (let offset = 0; ; offset += BATCH_SIZE_EMBED_ALL) {
  //     let batchData: InstaContent[];
  //     try {
  //       batchData = await this.instaContentRepository.find({
  //         where: commonConditions,
  //         select: ['code'],
  //         order: { createdAt: 'ASC' },
  //         skip: offset,
  //         take: BATCH_SIZE_EMBED_ALL,
  //       });
  //     } catch (error: any) {
  //       this.logger.error(
  //         `embedAll: Database query failed at offset ${offset}: ${error.message}`,
  //         error.stack,
  //       );
  //       throw new InternalServerErrorException(
  //         'Database query failed during batch processing for embedAll.',
  //       );
  //     }

  //     if (batchData.length === 0) {
  //       this.logger.log(
  //         `embedAll: No more items found at offset ${offset}. Loop finished.`,
  //       );
  //       break;
  //     }
  //     itemsProcessedInLoop += batchData.length;
  //     const dispatchPromises = batchData.map(async (row) => {
  //       try {
  //         await this.embeddingsSqsService.sendMessage({
  //           platform: 'instagram',
  //           code: row.code,
  //         });
  //         return true;
  //       } catch (err: any) {
  //         this.logger.error(
  //           `embedAll: Failed SQS send for ${row.code}: ${err.message}`,
  //           err.stack,
  //         );
  //         return false;
  //       }
  //     });

  //     const results = await Promise.all(dispatchPromises);
  //     dispatchedCount += results.filter((success) => success).length;

  //     if (
  //       offset + BATCH_SIZE_EMBED_ALL >= totalEligible &&
  //       batchData.length < BATCH_SIZE_EMBED_ALL
  //     ) {
  //       this.logger.log(
  //         `embedAll: Processed up to estimated total or last batch was small. Items fetched in loop: ${itemsProcessedInLoop}`,
  //       );
  //       break;
  //     }
  //     if (itemsProcessedInLoop >= totalEligible && totalEligible > 0) {
  //       this.logger.log(
  //         `embedAll: Processed items count reached or exceeded initial totalEligible. Items fetched in loop: ${itemsProcessedInLoop}`,
  //       );
  //       break;
  //     }
  //   }

  //   return {
  //     totalEligible: totalEligible,
  //     dispatched: dispatchedCount,
  //     message: `Embedding SQS messages queued for ${dispatchedCount} out of ${itemsProcessedInLoop} fetched videos (initial eligible count: ${totalEligible}).`,
  //   };
  // }

  /* ───────── Frames Methods ────────────────────────────────────────── */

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

  // TODO: Change SQS messages for AWS Batch calls

  // async extractFramesByCode(
  //   code: string,
  //   platform = 'instagram',
  // ): Promise<{ status: string; message: string }> {
  //   try {
  //     if (!(await this.codeExists(code))) {
  //       throw new NotFoundException(
  //         `Content with code ${code} does not exist in the database.`,
  //       );
  //     }
  //     await this.framesSqsService.sendMessage({ shortcode: code, platform });
  //     return {
  //       status: 'success',
  //       message: `Frame extraction process initiated for code: ${code}`,
  //     };
  //   } catch (error: any) {
  //     this.logger.error(
  //       `Error initiating frame extraction for code ${code}: ${error.message}`,
  //       error.stack,
  //     );
  //     if (error instanceof HttpException) throw error;
  //     throw new InternalServerErrorException(
  //       'Error initiating frame extraction by code.',
  //     );
  //   }
  // }

  // TODO: Change SQS messages for AWS Batch calls

  // async extractAllFrames(): Promise<{
  //   message: string;
  //   totalEligible: number;
  //   dispatched: number;
  // }> {
  //   const commonConditions: FindOptionsWhere<InstaContent> = {
  //     isDownloaded: true,
  //     isExtracted: false,
  //   };

  //   let totalEligible = 0;
  //   try {
  //     totalEligible = await this.instaContentRepository.count({
  //       where: commonConditions,
  //     });
  //   } catch (countError: any) {
  //     this.logger.error(
  //       `extractAllFrames: Failed to count eligible content: ${countError.message}`,
  //       countError.stack,
  //     );
  //     throw new InternalServerErrorException(
  //       'Failed to count content for frame extraction.',
  //     );
  //   }

  //   if (totalEligible === 0) {
  //     return {
  //       message: 'No new content to extract frames from.',
  //       totalEligible: 0,
  //       dispatched: 0,
  //     };
  //   }

  //   this.logger.log(
  //     `extractAllFrames: Found ${totalEligible} items eligible for frame extraction.`,
  //   );
  //   let successfullyDispatchedCount = 0;
  //   let itemsFetchedForDispatch = 0;

  //   for (let offset = 0; ; offset += BATCH_SIZE_FRAMES_EXTRACTION) {
  //     let batchData: InstaContent[];
  //     try {
  //       batchData = await this.instaContentRepository.find({
  //         where: commonConditions,
  //         select: ['code'],
  //         order: { createdAt: 'ASC' },
  //         skip: offset,
  //         take: BATCH_SIZE_FRAMES_EXTRACTION,
  //       });
  //     } catch (error: any) {
  //       this.logger.error(
  //         `extractAllFrames: Database query for batch failed at offset ${offset}: ${error.message}`,
  //         error.stack,
  //       );
  //       throw new InternalServerErrorException(
  //         'Database query failed during batch processing for extractAllFrames.',
  //       );
  //     }

  //     if (batchData.length === 0) {
  //       this.logger.log(
  //         `extractAllFrames: No more items found at offset ${offset}. Loop finished.`,
  //       );
  //       break;
  //     }
  //     itemsFetchedForDispatch += batchData.length;

  //     const dispatchPromises = batchData.map(async (row) => {
  //       try {
  //         await this.framesSqsService.sendMessage({
  //           shortcode: row.code,
  //           platform: 'instagram',
  //         });
  //         return true;
  //       } catch (err: any) {
  //         this.logger.error(
  //           `extractAllFrames: Failed SQS send for ${row.code}: ${err.message}`,
  //           err.stack,
  //         );
  //         return false;
  //       }
  //     });

  //     const results = await Promise.all(dispatchPromises);
  //     successfullyDispatchedCount += results.filter(
  //       (success) => success,
  //     ).length;

  //     if (itemsFetchedForDispatch >= totalEligible) {
  //       this.logger.log(
  //         `extractAllFrames: Processed items count reached or exceeded initial totalEligible. Items fetched: ${itemsFetchedForDispatch}`,
  //       );
  //       break;
  //     }
  //   }

  //   try {
  //     await this.updateLastExtractionTimestamp();
  //   } catch (tsError: any) {
  //     this.logger.error(
  //       `extractAllFrames: Failed to update last_extraction_at timestamp, but dispatching might have proceeded: ${tsError.message}`,
  //     );
  //   }

  //   return {
  //     message: `Frame extraction SQS messages queued for ${successfullyDispatchedCount} out of ${itemsFetchedForDispatch} fetched content items (initial eligible: ${totalEligible}).`,
  //     totalEligible: totalEligible,
  //     dispatched: successfullyDispatchedCount,
  //   };
  // }

  async getExtractionProgress(): Promise<{
    total: number;
    downloaded: number;
    extracted: number;
    embedded: number;
    downloadProgress: number;
    extractionProgress: number;
    embeddingsProgress: number;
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
          downloadProgress: calculatePercentage(data.downloaded, data.total),
          extractionProgress: calculatePercentage(data.extracted, data.total),
          embeddingsProgress: calculatePercentage(data.embedded, data.total),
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
