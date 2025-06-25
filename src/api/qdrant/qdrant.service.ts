// src/qdrant/qdrant.service.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { QdrantClient, ScoredPoint, Filter } from '@qdrant/js-client-rest';
import { Configuration, OpenAIApi } from 'openai';

@Injectable()
export class QdrantService {
  private client: QdrantClient;
  private openai: OpenAIApi;
  private readonly COLLECTION = 'video_frames';

  constructor() {
    // Initialize Qdrant client
    this.client = new QdrantClient({
      url: process.env.QDRANT_URL || 'http://qdrant.admin.oriane.xyz:6333',
    });

    // Initialize OpenAI client for embeddings
    const config = new Configuration({ apiKey: process.env.OPENAI_API_KEY });
    this.openai = new OpenAIApi(config);
  }

  /** Embed a text prompt into a 512-dim vector via OpenAI */
  async embedText(text: string): Promise<number[]> {
    try {
      const resp = await this.openai.createEmbedding({
        model: 'text-embedding-ada-002',
        input: text,
      });
      return resp.data.data[0].embedding;
    } catch (err) {
      throw new InternalServerErrorException('Failed to embed text', err);
    }
  }

  /**
   * Search Qdrant by a 512-dim vector.
   * @param vector   — the query embedding
   * @param filter   — optional Qdrant filter payload
   * @param topK     — how many hits to return
   */
  async searchByVector(
    vector: number[],
    filter: Filter | null = null,
    topK = 10,
  ): Promise<Array<{ id: string; similarity: number }>> {
    try {
      const hits = await this.client.search({
        collectionName: this.COLLECTION,
        vector,
        filter: filter ?? undefined,
        top: topK,
        withPayload: false,
        withVector: false,
      });

      return hits.map((pt: ScoredPoint) => ({
        id: pt.id as string,
        // Qdrant returns cosine *distance* as score; convert to similarity %
        similarity: Math.round((1 - pt.score) * 10000) / 100,
      }));
    } catch (err) {
      throw new InternalServerErrorException('Vector search failed', err);
    }
  }

  /**
   * Retrieve a single point by ID (to get its stored embedding).
   * @param id  — the point ID in Qdrant
   */
  async getPoint(id: string): Promise<{ vector: number[] }> {
    try {
      const pt = await this.client.retrieve({
        collectionName: this.COLLECTION,
        id,
      });
      if (!pt) {
        throw new InternalServerErrorException(`Point ${id} not found`);
      }
      return { vector: pt.vector as number[] };
    } catch (err) {
      throw new InternalServerErrorException('Failed to retrieve point', err);
    }
  }
}
