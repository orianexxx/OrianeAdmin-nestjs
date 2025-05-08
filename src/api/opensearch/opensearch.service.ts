import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { AwsOsService } from '../../aws/aws.os.service';
import { SupabaseService } from '../../database/supabase.service';

@Injectable()
export class OpenSearchService {
  private readonly logger = new Logger(OpenSearchService.name);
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

  /**
   * Fetches an image, embeds it via Bedrock, and returns top-k similar videos.
   */
  async searchVideosByImage(
    imageUrl: string,
    k: number = 10,
    numCandidates: number = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    // 1) Fetch & encode image
    const resp = await axios.get(imageUrl, { responseType: 'arraybuffer' });
    const imgB64 = Buffer.from(resp.data).toString('base64');

    // 2) Embed via Bedrock
    const bedrock = new BedrockRuntimeClient({
      region: this.region,
      credentials: defaultProvider(),
    });
    const cmd = new InvokeModelCommand({
      modelId: this.imageModelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputImage: imgB64,
        embeddingConfig: { outputEmbeddingLength: this.embDim },
      }),
    });
    const raw = await bedrock.send(cmd);
    const bodyBytes = await new Response(raw.body as any).arrayBuffer();
    const bodyText = new TextDecoder().decode(bodyBytes);
    const parsed = JSON.parse(bodyText);
    const embedding = parsed.embedding as number[];

    // 3) k-NN search
    return this.os.searchSimilarFrames(embedding, k, numCandidates, platform);
  }

  /**
   * Embed an image given a Base64 string of its bytes
   */
  async embedFromBase64(b64: string): Promise<number[]> {
    const client = new BedrockRuntimeClient({
      region: this.region,
      credentials: defaultProvider(),
    });
    const cmd = new InvokeModelCommand({
      modelId: this.imageModelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputImage: b64,
        embeddingConfig: { outputEmbeddingLength: this.embDim },
      }),
    });

    const resp = await client.send(cmd);
    // resp.body is a stream/Uint8Array; convert and parse:
    const text = await new Response(resp.body as any).text();
    const json = JSON.parse(text);
    return json.embedding as number[];
  }

  /**
   * Convenience: fetch a public URL, encode, and embed
   */
  async embedFromUrl(url: string): Promise<number[]> {
    const resp = await axios.get<ArrayBuffer>(url, {
      responseType: 'arraybuffer',
    });
    const b64 = Buffer.from(resp.data).toString('base64');
    return this.embedFromBase64(b64);
  }

  /**
   * Convenience: embed a Node Buffer or Uint8Array directly
   */
  async embedFromBuffer(buf: Buffer | Uint8Array): Promise<number[]> {
    const b64 = Buffer.isBuffer(buf)
      ? buf.toString('base64')
      : Buffer.from(buf).toString('base64');
    return this.embedFromBase64(b64);
  }

  async searchSimilarVideosFromBase64(
    b64: string,
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    const vector = await this.embedFromBase64(b64);
    return this.os.searchSimilarVideos(vector, k, numCandidates, platform);
  }

  /**
   * Embed a text string using amazon.titan-embed-text-v2:0
   */
  async embedFromText(text: string): Promise<number[]> {
    const client = new BedrockRuntimeClient({
      region: this.region,
      credentials: defaultProvider(),
    });

    const cmd = new InvokeModelCommand({
      modelId: this.textModelId, // amazon.titan-embed-text-v2:0
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputText: text,
        dimensions: this.embDim, // 512
        normalize: true, // enforce unit-norm
      }),
    });

    const raw = await client.send(cmd);
    const bodyText = await new Response(raw.body as any).text();
    const { embedding } = JSON.parse(bodyText);
    return embedding as number[];
  }

  async searchVideosHybrid(
    q: string,
    size = 10,
    numCandidates = 100,
  ): Promise<Array<{ code: string; score: number }>> {
    // 1) get your text embedding
    const queryVector = await this.embedFromText(q);
    console.log(JSON.stringify(queryVector));

    // 2) text-only search
    const textHits = await this.os.search<{ code: string; score: number }>(
      'videos',
      {
        size,
        query: {
          multi_match: {
            query: q,
            fields: ['code.text^3', 'platform.text', 'video_id'],
          },
        },
        _source: ['code'],
      },
    );

    // 3) vector (k-NN) search
    const vecHits = await this.os.search<{ code: string; score: number }>(
      'videos',
      {
        size,
        knn: {
          field: 'vector',
          query_vector: queryVector,
          k: size,
          num_candidates: numCandidates,
        },
        _source: ['code'],
      },
    );

    // 4) merge & re-rank client-side
    const α = 0.5; // weight for text vs vector
    const scores = new Map<string, number>();

    // give higher-ranked docs more weight
    textHits.forEach((hit, i) => {
      scores.set(hit.code, α * (size - i));
    });
    vecHits.forEach((hit, i) => {
      const prev = scores.get(hit.code) || 0;
      scores.set(hit.code, prev + (1 - α) * (size - i));
    });

    // build final sorted list
    return Array.from(scores.entries())
      .sort(([, a], [, b]) => b - a)
      .slice(0, size)
      .map(([code, score]) => ({ code, score }));
  }

  /**
   * Embed both text + image via the multi-modal image model
   */
  async embedFromMultiModal(text: string, b64: string): Promise<number[]> {
    const client = new BedrockRuntimeClient({
      region: this.region,
      credentials: defaultProvider(),
    });

    const cmd = new InvokeModelCommand({
      modelId: this.imageModelId, // amazon.titan-embed-image-v1
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputText: text,
        inputImage: b64,
        // embeddingConfig if your image model supports it:
        embeddingConfig: { outputEmbeddingLength: this.embDim },
      }),
    });

    const raw = await client.send(cmd);
    const bodyText = await new Response(raw.body as any).text();
    const { embedding } = JSON.parse(bodyText);
    return embedding as number[];
  }
}
