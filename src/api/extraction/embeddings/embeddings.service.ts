import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AwsSqsService } from '../../../aws/aws.sqs.service';
import { SupabaseService } from '../../../database/supabase.service';

const BATCH_SIZE = 1000;

@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);

  constructor(
    private readonly db: SupabaseService,
    private readonly config: ConfigService,
  ) {}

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

    let total = 0;
    let dispatched = 0;
    let offset = 0;

    while (true) {
      const { data, error } = await client
        .from('insta_content')
        .select('code, platform')
        .eq('is_embedded', false)
        .range(offset, offset + BATCH_SIZE - 1);

      if (error)
        throw new HttpException(
          `Supabase query failed: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );

      if (data.length === 0) break;

      total += data.length;

      // fire‑and‑forget in parallel (throttle if you like)
      await Promise.all(
        data.map((row) =>
          sqs
            .sendMessage({
              platform: row.platform ?? 'instagram',
              code: row.code,
            })
            .then(() => dispatched++)
            .catch((err) =>
              this.logger.error(
                `Failed SQS send for ${row.code}: ${err.message}`,
              ),
            ),
        ),
      );

      if (data.length < BATCH_SIZE) break;
      offset += BATCH_SIZE;
    }

    return {
      total,
      dispatched,
      message: `Embedding queued for ${dispatched}/${total} videos`,
    };
  }
}
