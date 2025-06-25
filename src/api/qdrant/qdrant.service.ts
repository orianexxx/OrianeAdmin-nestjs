// src/qdrant/qdrant.service.ts
import {
  Injectable,
  OnModuleInit,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import Docker from 'dockerode';
import axios from 'axios';
import FormData from 'form-data';
import { QdrantClient } from '@qdrant/js-client-rest';

@Injectable()
export class QdrantService implements OnModuleInit {
  private docker = new Docker();
  private readonly cipContainerName = 'jina_cip_v2';
  private readonly cipImage = 'jinaai/cip:latest';
  private readonly cipPort = 8080;
  private readonly cipUrl = `http://localhost:${this.cipPort}`;
  private readonly COLLECTION = 'video_frames';

  private readonly qdrant = new QdrantClient({
    url: process.env.QDRANT_URL || 'http://qdrant.admin.oriane.xyz:6333',
    apiKey: process.env.QDRANT_API_KEY,
  });

  // Ensure our local CIP container is running on startup
  async onModuleInit() {
    let info = (await this.docker.listContainers({ all: true })).find((c) =>
      c.Names.includes(`/${this.cipContainerName}`),
    );

    if (!info) {
      // Pull & create
      await new Promise((res, rej) =>
        this.docker.pull(this.cipImage, (e, stream) =>
          e ? rej(e) : this.docker.modem.followProgress(stream, res, rej),
        ),
      );
      const created = await this.docker.createContainer({
        name: this.cipContainerName,
        Image: this.cipImage,
        ExposedPorts: { '8080/tcp': {} },
        HostConfig: {
          PortBindings: { '8080/tcp': [{ HostPort: `${this.cipPort}` }] },
        },
      });
      info = { Id: created.id } as any;
    }

    const container = this.docker.getContainer(info.Id);
    const state = await container.inspect();
    if (!state.State.Running) {
      await container.start();
    }

    // give CIP a moment to be ready
    await new Promise((r) => setTimeout(r, 5000));
  }

  /** Text → 512-dim vector via local CIP */
  async embedText(text: string): Promise<number[]> {
    try {
      const { data } = await axios.post(`${this.cipUrl}/encode/text`, {
        data: text,
      });
      return data.embedding as number[];
    } catch (err) {
      throw new InternalServerErrorException('CIP text embed failed', err);
    }
  }

  /** Image → 512-dim vector via local CIP */
  async embedImage(buffer: Buffer): Promise<number[]> {
    try {
      const form = new FormData();
      form.append('file', buffer, {
        filename: 'upload.jpg',
        contentType: 'image/jpeg',
      });

      const { data } = await axios.post(`${this.cipUrl}/encode/image`, form, {
        headers: form.getHeaders(),
      });
      return data.embedding as number[];
    } catch (err) {
      throw new InternalServerErrorException('CIP image embed failed', err);
    }
  }

  /**
   * Upsert a single image into Qdrant.
   */
  async addImage(
    buffer: Buffer,
    metadata: Record<string, any>,
  ): Promise<{ id: string }> {
    const vector = await this.embedImage(buffer);
    try {
      await this.qdrant.upsert(this.COLLECTION, {
        points: [
          {
            id: metadata.id,
            vector,
            payload: metadata,
          },
        ],
      });
      return { id: metadata.id };
    } catch (err) {
      throw new InternalServerErrorException('Failed to upsert image', err);
    }
  }

  /**
   * Search Qdrant by a 512-dim vector.
   */
  async searchByVector(
    vector: number[],
    filter: any = undefined,
    topK = 10,
  ): Promise<Array<{ id: string; similarity: number }>> {
    try {
      const hits: Array<any> = await this.qdrant.search(this.COLLECTION, {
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

  /**
   * Retrieve a stored point’s vector by ID.
   */
  async getPoint(id: string): Promise<{ vector: number[] }> {
    try {
      const pt: any = await this.qdrant.retrieve(this.COLLECTION, {
        ids: [id],
      });
      if (!pt) {
        throw new NotFoundException(`Point ${id} not found`);
      }
      return { vector: pt.vector as number[] };
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      throw new InternalServerErrorException('Retrieve point failed', err);
    }
  }
}
