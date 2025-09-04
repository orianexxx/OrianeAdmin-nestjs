import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as OpenSearchClient } from '@opensearch-project/opensearch';
import { AwsSigv4Signer } from '@opensearch-project/opensearch/aws';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts';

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
    const endpoint = this.config.get<string>('AWS_OPENSEARCH_URL')!;
    const region = this.config.get<string>('AWS_REGION') || 'us-east-1';
    if (!endpoint) throw new Error('Missing AWS_OPENSEARCH_URL');

    // log who we are
    const sts = new STSClient({ region });
    const command = new GetCallerIdentityCommand({});
    const id = await sts.send(command);
    this.logger.log(`🔑 Calls signed as: ${JSON.stringify(id)}`);

    // *** KEY CHANGE: specify service: 'aoss' ***
    const signerOptions = {
      region,
      service: 'aoss',
      getCredentials: defaultProvider(),
    };

    this.client = new OpenSearchClient({
      ...AwsSigv4Signer(signerOptions as any),
      node: endpoint,
    });
    this.logger.log('OpenSearch client initialized');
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

  /** Count documents in the given index */
  async count(index: string): Promise<number> {
    const resp = await this.client.count({ index });
    // OpenSearch returns { count: number, _shards: { … } }
    return (resp.body as any).count;
  }

  async search<T = any>(
    index: string,
    body: Record<string, any>,
  ): Promise<T[]> {
    const resp = await this.client.search({ index, body });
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

  // src/aws/aws.os.service.ts

  async searchSimilarFrames(
    vector: number[],
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    // build the k-NN clause
    const knnClause = {
      knn: {
        field: 'vector',
        query_vector: vector,
        k,
        num_candidates: numCandidates,
      },
    };

    // assemble the full DSL
    const body: any = {
      size: k,
      ...knnClause,
      collapse: { field: 'code' },
      _source: ['code'],
    };

    // if you want to filter by platform, wrap in a bool
    if (platform) {
      body.query = {
        bool: {
          filter: [{ term: { platform } }],
          must: [{ knn: knnClause.knn }],
        },
      };
      delete body.knn; // move knn inside query.bool.must
    }

    const resp = await this.client.search({
      index: this.frameIndex,
      body,
    });

    return (resp.body.hits.hits as any[]).map((h) => ({
      code: h._source.code,
      score: h._score,
    }));
  }

  // in AwsOsService
  async searchSimilarVideos(
    vector: number[],
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    // build the k-NN clause
    const knn: any = {
      field: 'vector',
      query_vector: vector,
      k,
      num_candidates: numCandidates,
    };

    // if you need to filter by platform, put it inside the knn clause
    if (platform) {
      knn.filter = { term: { platform } };
    }

    // assemble the final body
    const body: any = {
      size: k,
      knn, // <--- top‐level knn
      _source: ['code'],
    };

    const resp = await this.client.search({
      index: this.videoIndex,
      body,
    });

    return (resp.body.hits.hits as any[]).map((h) => ({
      code: h._source.code,
      score: h._score,
    }));
  }
}
