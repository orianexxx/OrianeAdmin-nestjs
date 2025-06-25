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
  private readonly clipUrl = process.env.CIP_URL || 'http://clip-service:51000';
  private readonly COLLECTION = 'video_frames';
  private readonly qdrant = new QdrantClient({
    url: process.env.QDRANT_URL || 'http://qdrant.admin.oriane.xyz:6333',
  });

  /** Text → 512-dim vector via CLIP-as-Service */
  async embedText(text: string): Promise<number[]> {
    try {
      const { data } = await axios.post(`${this.clipUrl}/encode/text`, {
        data: text,
      });
      return data.embedding as number[];
    } catch (err) {
      throw new InternalServerErrorException('Text embedding failed', err);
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

      const { data } = await axios.post(`${this.clipUrl}/encode/image`, form, {
        headers: form.getHeaders(),
      });
      return data.embedding as number[];
    } catch (err) {
      throw new InternalServerErrorException('Image embedding failed', err);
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
    } catch (err) {
      throw new InternalServerErrorException('Failed to upsert image', err);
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
    } catch (err) {
      throw new InternalServerErrorException('Vector search failed', err);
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
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      throw new InternalServerErrorException('Retrieve point failed', err);
    }
  }
}
