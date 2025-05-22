import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelCommandInput,
  InvokeModelCommandOutput,
} from '@aws-sdk/client-bedrock-runtime';
import { AwsOsService } from '../../aws/aws.os.service';

@Injectable()
export class OpenSearchService {
  private readonly logger = new Logger(OpenSearchService.name);
  private readonly imageModelId: string;
  private readonly textModelId: string;
  private readonly embDim: number;
  private readonly region: string;
  private bedrockClient: BedrockRuntimeClient;

  constructor(
    private readonly configService: ConfigService,
    private readonly awsOsService: AwsOsService,
  ) {
    this.region = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    this.imageModelId =
      this.configService.get<string>('IMAGE_MODEL_ID') ||
      'amazon.titan-embed-image-v1';
    this.textModelId =
      this.configService.get<string>('TEXT_MODEL_ID') ||
      'amazon.titan-embed-text-v2:0';
    this.embDim = Number(this.configService.get<string>('EMB_DIM') || '1024');

    this.bedrockClient = new BedrockRuntimeClient({
      region: this.region,
      credentials: defaultProvider(),
    });
    this.logger.log(
      'OpenSearchService instantiated and BedrockRuntimeClient initialized.',
    );
  }

  /**
   * Helper to invoke Bedrock model and parse response.
   */
  private async invokeBedrockModel(
    modelId: string,
    body: Record<string, any>,
  ): Promise<number[]> {
    const commandInput: InvokeModelCommandInput = {
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(body),
    };

    try {
      const command = new InvokeModelCommand(commandInput);
      const rawResponse: InvokeModelCommandOutput =
        await this.bedrockClient.send(command);

      const bodyText = new TextDecoder().decode(rawResponse.body);
      const parsedResponse = JSON.parse(bodyText);

      if (
        !parsedResponse.embedding ||
        !Array.isArray(parsedResponse.embedding)
      ) {
        this.logger.error(
          'Bedrock InvokeModel response missing or invalid embedding array:',
          parsedResponse,
        );
        throw new InternalServerErrorException(
          'Failed to get valid embedding from Bedrock model.',
        );
      }
      return parsedResponse.embedding as number[];
    } catch (error: any) {
      this.logger.error(
        `Error invoking Bedrock model ${modelId}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Bedrock model invocation failed for ${modelId}: ${error.message}`,
      );
    }
  }

  /**
   * Fetches an image from a URL, embeds it via Bedrock, and returns top-k similar videos from OpenSearch.
   */
  async searchVideosByImage(
    imageUrl: string,
    k: number = 10,
    numCandidates: number = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    this.logger.debug(`Searching videos by image URL: ${imageUrl}`);
    // 1) Fetch & encode image
    let imgB64: string;
    try {
      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
      });
      imgB64 = Buffer.from(response.data).toString('base64');
    } catch (error: any) {
      this.logger.error(
        `Failed to fetch or encode image from URL ${imageUrl}: ${error.message}`,
        error.stack,
      );
      throw new HttpException(
        'Failed to fetch image from URL.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // 2) Embed via Bedrock using the centralized client
    const embedding = await this.invokeBedrockModel(this.imageModelId, {
      inputImage: imgB64,
      embeddingConfig: { outputEmbeddingLength: this.embDim },
    });

    // 3) k-NN search via AwsOsService
    this.logger.debug(
      `Performing k-NN search with ${embedding.length}-dim vector, k=${k}, numCandidates=${numCandidates}`,
    );
    return this.awsOsService.searchSimilarFrames(
      embedding,
      k,
      numCandidates,
      platform,
    );
  }

  /**
   * Embeds an image provided as a Base64 string.
   */
  async embedImageFromBase64(b64: string): Promise<number[]> {
    this.logger.debug('Embedding image from Base64 string.');
    return this.invokeBedrockModel(this.imageModelId, {
      inputImage: b64,
      embeddingConfig: { outputEmbeddingLength: this.embDim },
    });
  }

  /**
   * Convenience method: fetches an image from a public URL, encodes it to Base64, and then embeds it.
   */
  async embedImageFromUrl(url: string): Promise<number[]> {
    this.logger.debug(`Embedding image from URL: ${url}`);
    let imgB64: string;
    try {
      const response = await axios.get<ArrayBuffer>(url, {
        responseType: 'arraybuffer',
      });
      imgB64 = Buffer.from(response.data).toString('base64');
    } catch (error: any) {
      this.logger.error(
        `Failed to fetch image for embedding from URL ${url}: ${error.message}`,
        error.stack,
      );
      throw new HttpException(
        'Failed to fetch image from URL for embedding.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.embedImageFromBase64(imgB64);
  }

  /**
   * Convenience method: embeds an image from a Node.js Buffer or Uint8Array directly.
   */
  async embedImageFromBuffer(buf: Buffer | Uint8Array): Promise<number[]> {
    this.logger.debug('Embedding image from buffer.');
    const b64 = Buffer.isBuffer(buf)
      ? buf.toString('base64')
      : Buffer.from(buf).toString('base64');
    return this.embedImageFromBase64(b64);
  }

  /**
   * Searches for similar videos in OpenSearch using an image provided as a Base64 string.
   */
  async searchSimilarVideosFromBase64(
    b64: string,
    k = 10,
    numCandidates = 100,
    platform?: string,
  ): Promise<Array<{ code: string; score: number }>> {
    this.logger.debug('Searching similar videos from Base64 image string.');
    const vector = await this.embedImageFromBase64(b64);
    return this.awsOsService.searchSimilarVideos(
      vector,
      k,
      numCandidates,
      platform,
    );
  }

  /**
   * Embeds a text string.
   */
  async embedText(text: string): Promise<number[]> {
    this.logger.debug(
      `Embedding text (first 50 chars): "${text.substring(0, 50)}..."`,
    );
    return this.invokeBedrockModel(this.textModelId, {
      inputText: text,
      // TODO: 'dimensions' and 'normalize' might be specific to certain Titan text models.
      // The v1 text model for embeddings usually doesn't take these.
      // If using amazon.titan-embed-text-v1, these might not be needed or supported.
      // For amazon.titan-embed-text-v2, 'dimensions' and 'normalize' are valid.
      // Let's assume v2 as per your config.
      ...(this.textModelId.includes('-v2') && {
        dimensions: this.embDim,
        normalize: true,
      }),
    });
  }

  /**
   * Performs a hybrid search in OpenSearch using both text query and its vector embedding.
   */
  async searchVideosHybrid(
    queryText: string,
    size = 10,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _numCandidates = 100,
  ): Promise<Array<{ code: string; score: number }>> {
    this.logger.debug(`Performing hybrid search for query: "${queryText}"`);
    // 1) Get text embedding
    const queryVector = await this.embedText(queryText);

    // 2) Text-only (keyword) search via AwsOsService
    const textSearchQueryBody = {
      size,
      query: {
        multi_match: {
          query: queryText,
          fields: ['code.text^3', 'platform.text', 'video_id'],
        },
      },
      _source: ['code'],
    };
    this.logger.debug('Performing text-only part of hybrid search...');
    const textHits = await this.awsOsService.search<{
      code: string;
      score: number;
    }>('videos', textSearchQueryBody);

    // 3) Vector (k-NN) search via AwsOsService
    const vectorSearchQueryBody = {
      size, // k for k-NN
      _source: ['code'], // Request only the 'code' field
      // The actual k-NN query structure depends on how your OpenSearch index field 'vector' is configured
      // This is a common structure for k-NN plugin:
      query: {
        knn: {
          [this.configService.get<string>('OPENSEARCH_VECTOR_FIELD_NAME') ||
          'vector']: {
            // Use configured vector field name
            vector: queryVector,
            k: size, // Number of nearest neighbors to retrieve
            // num_candidates is often a parameter of the index settings or search method, not directly in knn query block
          },
        },
      },
      // If using the standard k-NN query format directly:
      // "knn": {
      //   "field": this.configService.get<string>('OPENSEARCH_VECTOR_FIELD_NAME') || 'vector',
      //   "query_vector": queryVector,
      //   "k": size,
      //   "num_candidates": numCandidates // This might be an index setting or part of the search method in AwsOsService
      // }
    };
    this.logger.debug('Performing vector (k-NN) part of hybrid search...');
    const vecHits = await this.awsOsService.search<{
      code: string;
      score: number;
    }>('videos', vectorSearchQueryBody);

    // 4) Merge & re-rank client-side (Reciprocal Rank Fusion or simple weighted sum)
    // This is a simple weighted re-ranking based on rank position.
    // More sophisticated methods like Reciprocal Rank Fusion (RRF) can be used.
    const alpha = 0.5; // Weight for text vs vector scores/ranks
    const scores = new Map<string, number>();

    this.logger.debug(
      `Text hits: ${textHits.length}, Vector hits: ${vecHits.length} before re-ranking.`,
    );
    textHits.forEach((hit, i) => {
      scores.set(hit.code, (scores.get(hit.code) || 0) + alpha * (1 / (i + 1)));
    });
    vecHits.forEach((hit, i) => {
      scores.set(
        hit.code,
        (scores.get(hit.code) || 0) + (1 - alpha) * (1 / (i + 1)),
      );
    });

    const rerankedResults = Array.from(scores.entries())
      .sort(([, scoreA], [, scoreB]) => scoreB - scoreA)
      .slice(0, size)
      .map(([code, score]) => ({ code, score }));

    this.logger.debug(
      `Hybrid search re-ranked results count: ${rerankedResults.length}`,
    );
    return rerankedResults;
  }

  /**
   * Embeds both text and image using a multi-modal Bedrock model (e.g., Titan Image Embed V1).
   */
  async embedMultiModal(text: string, b64Image: string): Promise<number[]> {
    // Renamed from embedFromMultiModal
    this.logger.debug(
      `Embedding multi-modally (text and image). Text starts: "${text.substring(0, 30)}"`,
    );
    return this.invokeBedrockModel(this.imageModelId, {
      // Titan Image Embed V1 handles multimodal
      inputText: text, // Optional for Titan Image Embed V1
      inputImage: b64Image,
      embeddingConfig: { outputEmbeddingLength: this.embDim },
    });
  }
}
