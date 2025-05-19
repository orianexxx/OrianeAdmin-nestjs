import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { AwsOsService } from '../../../aws/aws.os.service';
import { SupabaseService } from '../../../database/database.service';

const BATCH_SIZE = 1000;

@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);
  private readonly imageModelId: string;
  private readonly textModelId: string;
  private readonly embDim: number;
  private readonly region: string;

  constructor(
    private readonly db: SupabaseService,
    private readonly config: ConfigService,
    private readonly os: AwsOsService,
  ) {
    this.region = this.config.get<string>('AWS_REGION') || 'us-east-1';
    this.imageModelId =
      this.config.get<string>('IMAGE_MODEL_ID') ||
      'amazon.titan-embed-image-v1';
    this.textModelId =
      this.config.get<string>('TEXT_MODEL_ID') ||
      'amazon.titan-embed-text-v2:0';
    this.embDim = Number(this.config.get<string>('EMB_DIM') || '1024');
  }

  /* ───────── helpers ─────────────────────────────────────────── */

  /** Does the shortcode exist in `insta_content`? */
  private async codeExists(code: string): Promise<boolean> {
    const { data, error } = await this.db
      .getClient()
      .from('insta_content')
      .select('code')
      .eq('code', code)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data !== null;
  }

  /** Has this video already been **embedded**? */
  private async alreadyEmbedded(code: string): Promise<boolean> {
    const { data, error } = await this.db
      .getClient()
      .from('insta_content')
      .select('is_embedded')
      .eq('code', code)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data?.is_embedded === true;
  }

  /** Initialise + return the SQS helper that talks to the *embeddings* queue */
  private async sqs(): Promise<AwsSqsService> {
    const url = this.config.get<string>('AWS_SQS_EMBEDDINGS_URL');
    if (!url) throw new Error('Missing AWS_SQS_EMBEDDINGS_URL in env');
    const svc = new AwsSqsService(this.config, url);
    await svc.onModuleInit();
    return svc;
  }

  /* ───────── public API (1‑by‑1) ──────────────────────────────── */

  /**
   * Trigger embedding for a single video.
   * ‑ checks the code exists
   * ‑ skips if already embedded
   * ‑ publishes `{ platform, code }` to the SQS queue your Lambda reads
   */
  async embedByCode(
    code: string,
    platform = 'instagram',
  ): Promise<{ status: string; message: string }> {
    try {
      if (!(await this.codeExists(code))) {
        throw new HttpException(`Code ${code} not found`, HttpStatus.NOT_FOUND);
      }
      if (await this.alreadyEmbedded(code)) {
        return {
          status: 'skipped',
          message: `Code ${code} already embedded`,
        };
      }

      const sqs = await this.sqs();
      await sqs.sendMessage({ platform, code });

      return {
        status: 'success',
        message: `Embedding kicked off for ${code}`,
      };
    } catch (err) {
      this.logger.error(`embedByCode(${code}) → ${err.message}`);
      if (err instanceof HttpException) throw err;
      throw new HttpException(
        'Error starting embedding',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /* ───────── public API (bulk) ────────────────────────────────── */

  /**
   * Push *every* still‑unembedded video into the queue in batches.
   * Returns total rows scanned and successfully dispatched.
   */
  async embedAll(): Promise<{
    total: number;
    dispatched: number;
    message: string;
  }> {
    const client = this.db.getClient();
    const sqs = await this.sqs();
    // 1) Count how many need embedding
    const { count, error: countError } = await client
      .from('insta_content')
      .select('code', { count: 'exact', head: true })
      .eq('is_downloaded', true)
      .eq('is_extracted', true)
      .eq('is_embedded', false);
    if (countError) {
      throw new HttpException(
        `Supabase count query failed: ${countError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const totalToProcess = count ?? 0;
    if (totalToProcess === 0) {
      return {
        total: 0,
        dispatched: 0,
        message: 'No new content to embed',
      };
    }
    let dispatched = 0;
    let processed = 0;
    // 2) Loop in batches
    for (let offset = 0; offset < totalToProcess; offset += BATCH_SIZE) {
      const { data, error } = await client
        .from('insta_content')
        .select('code')
        .eq('is_downloaded', true)
        .eq('is_extracted', true)
        .eq('is_embedded', false)
        .range(offset, offset + BATCH_SIZE - 1);
      if (error) {
        throw new HttpException(
          `Supabase query failed: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      if (data.length === 0) {
        break; // nothing left
      }
      processed += data.length;
      // fire-and-forget each SQS send, count successes
      await Promise.all(
        data.map((row) =>
          sqs
            .sendMessage({
              platform: 'instagram',
              code: row.code,
            })
            .then(() => {
              dispatched++;
            })
            .catch((err) =>
              this.logger.error(
                `Failed SQS send for ${row.code}: ${err.message}`,
              ),
            ),
        ),
      );
    }
    return {
      total: processed,
      dispatched,
      message: `Embedding queued for ${dispatched}/${processed} videos`,
    };
  }
}
