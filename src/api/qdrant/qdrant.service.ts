import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import axios from 'axios';
import FormData from 'form-data';
import { QdrantClient } from '@qdrant/js-client-rest';

@Injectable()
export class QdrantService {
  private readonly clipUrl =
    process.env.CLIP_URL || 'http://clip-service:51000';
  private readonly COLLECTION = 'video_frames';
  private readonly qdrant = new QdrantClient({
    url: process.env.QDRANT_URL || 'http://qdrant.admin.oriane.xyz:6333',
  });

  /** Text → 512-dim vector via CLIP-as-Service */
  async embedText(text: string): Promise<number[]> {
    try {
      const { data } = await axios.post(`${this.clipUrl}/post`, {
        data: [{ text }],
        execEndpoint: '/',
      });
      return data.data[0].embedding as number[];
    } catch (err: any) {
      console.error(
        'embedText error:',
        err.response?.data || err.message || err,
      );
      // Include underlying message for debugging
      throw new InternalServerErrorException(
        `Text embedding failed: ${err.response?.data?.error || err.message}`,
      );
    }
  }

  /** Image → 512-dim vector via CLIP-as-Service */
  async embedImage(buffer: Buffer): Promise<number[]> {
    try {
      const form = new FormData();
      form.append('file', buffer, {
        filename: 'upload.jpg',
        contentType: 'image/jpeg',
      });

      const { data } = await axios.post(`${this.clipUrl}/post`, {
        data: [{ image: buffer }],
        execEndpoint: '/',
      });
      return data.data[0].embedding as number[];
    } catch (err: any) {
      console.error(
        'embedImage error:',
        err.response?.data || err.message || err,
      );
      throw new InternalServerErrorException(
        `Image embedding failed: ${err.response?.data?.error || err.message}`,
      );
    }
  }

  /** Search by vector */
  async searchByVector(
    vector: number[],
    filter?: any,
    topK = 10,
  ): Promise<Array<{ id: string; similarity: number }>> {
    try {
      const hits = await this.qdrant.search(this.COLLECTION, {
        vector,
        filter,
        limit: topK,
        with_payload: false,
        with_vector: false,
      });
      return hits.map((pt) => ({
        id: String(pt.id),
        similarity: Number(((1 - pt.score) * 100).toFixed(2)),
      }));
    } catch (err: any) {
      console.error('searchByVector error:', err);
      throw new InternalServerErrorException('Vector search failed');
    }
  }

  /** Insert an image point into Qdrant */
  async addImage(
    buffer: Buffer,
    metadata: Record<string, any>,
  ): Promise<{ id: string }> {
    const vector = await this.embedImage(buffer);
    try {
      await this.qdrant.upsert(this.COLLECTION, {
        points: [{ id: metadata.id, vector, payload: metadata }],
      });
      return { id: metadata.id };
    } catch (err: any) {
      console.error('addImage error:', err);
      throw new InternalServerErrorException('Failed to upsert image');
    }
  }

  /** Retrieve a stored vector by ID */
  async getPoint(id: string): Promise<{ vector: number[] }> {
    try {
      const pt: any = await this.qdrant.retrieve(this.COLLECTION, {
        ids: [id],
      });
      if (!pt) throw new NotFoundException(`Point ${id} not found`);
      return { vector: pt.vector as number[] };
    } catch (err: any) {
      if (err instanceof NotFoundException) throw err;
      console.error('getPoint error:', err);
      throw new InternalServerErrorException('Retrieve point failed');
    }
  }
}
