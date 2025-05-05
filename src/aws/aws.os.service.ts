import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as OpenSearchClient } from '@opensearch-project/opensearch';
import { AwsSigv4Signer } from '@opensearch-project/opensearch/aws';
import { defaultProvider } from '@aws-sdk/credential-provider-node';

@Injectable()
export class AwsOsService implements OnModuleInit {
  private client!: OpenSearchClient;
  private readonly logger = new Logger(AwsOsService.name);
  private readonly videoIndex =
    this.config.get<string>('OS_VIDEO_INDEX') || 'videos';
  private readonly frameIndex =
    this.config.get<string>('OS_FRAME_INDEX') || 'video_frames';

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const endpoint = this.config.get<string>('AWS_OS_ENDPOINT')!;
    const region = this.config.get<string>('AWS_REGION') || 'us-east-1';
    if (!endpoint) throw new Error('Missing AWS_OS_ENDPOINT');
    const signerOptions = {
      region,
      getCredentials: defaultProvider(), // auto‐rotating creds
    };
    this.client = new OpenSearchClient({
      ...AwsSigv4Signer(signerOptions),
      node: endpoint,
    });
    this.logger.log('✅ OpenSearch client initialized');
  }

  getClient(): OpenSearchClient {
    if (!this.client) throw new Error('OpenSearch client not ready');
    return this.client;
  }

  // ————————————————————————————————————————————————————————————————
  // Generic CRUD / bulk / search helpers
  // ————————————————————————————————————————————————————————————————

  async indexDocument<T = any>(
    index: string,
    id: string,
    doc: T,
    refresh: boolean = true,
  ): Promise<void> {
    await this.client.index({
      index,
      id,
      body: doc,
      refresh: refresh ? 'true' : undefined,
    });
    this.logger.log(`Indexed ${id} → ${index}`);
  }

  async bulkIndex<T = any>(
    index: string,
    items: Array<{ id: string; body: T }>,
    refresh: boolean = false,
  ): Promise<void> {
    if (!items.length) return;
    const body = items.flatMap((i) => [
      { index: { _index: index, _id: i.id } },
      i.body,
    ]);
    const resp = await this.client.bulk({
      body,
      refresh: refresh ? 'true' : undefined,
    });
    if (resp.body.errors) {
      this.logger.error('Bulk errors', resp.body);
      throw new Error('Bulk indexing failed');
    }
    this.logger.log(`Bulk indexed ${items.length} docs → ${index}`);
  }

  async search<T = any>(
    index: string,
    query: Record<string, any>,
    size: number = 10,
  ): Promise<T[]> {
    const resp = await this.client.search({
      index,
      body: { query, size },
    });
    const hits = (resp.body as any).hits.hits as Array<{ _source: T }>;
    return hits.map((h) => h._source);
  }

  async deleteById(
    index: string,
    id: string,
    refresh: boolean = false,
  ): Promise<void> {
    await this.client.delete({
      index,
      id,
      refresh: refresh ? 'true' : undefined,
    });
    this.logger.log(`Deleted ${id} from ${index}`);
  }

  // ————————————————————————————————————————————————————————————————
  // k-NN helpers for your video_frames & videos indices
  // ————————————————————————————————————————————————————————————————

  async searchSimilarFrames(
    vector: number[],
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    const body: any = {
      size: k,
      query: { knn: { vector: { vector, k, num_candidates: numCandidates } } },
      collapse: { field: 'code' },
      _source: ['code'],
    };
    if (platform) {
      body.query = {
        bool: {
          filter: [{ term: { platform } }],
          must: [body.query],
        },
      };
    }
    const resp = await this.client.search({
      index: this.frameIndex,
      body,
    });
    return (
      (resp.body as any).hits.hits as Array<{
        _source: { code: string };
        _score: number;
      }>
    ).map((h) => ({ code: h._source.code, score: h._score }));
  }

  async searchSimilarVideos(
    vector: number[],
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    const body: any = {
      size: k,
      query: { knn: { vector: { vector, k, num_candidates: numCandidates } } },
      _source: ['code'],
    };
    if (platform) {
      body.query = {
        bool: {
          filter: [{ term: { platform } }],
          must: [body.query],
        },
      };
    }
    const resp = await this.client.search({
      index: this.videoIndex,
      body,
    });
    return (
      (resp.body as any).hits.hits as Array<{
        _source: { code: string };
        _score: number;
      }>
    ).map((h) => ({ code: h._source.code, score: h._score }));
  }
}
