import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiResult } from '../../../entities/ai-results.entity';
import { DatabaseService } from '../../../database/database.service';

type AiResultPostPayload = Omit<
  AiResult,
  'id' | 'createdAt' | 'aiJob' | 'aiJobsRun'
>;

@Injectable()
export class AiResultsService {
  private readonly logger = new Logger(AiResultsService.name);

  constructor(
    @InjectRepository(AiResult)
    private readonly aiResultRepository: Repository<AiResult>,
    private readonly databaseService: DatabaseService,
  ) {}

  async getAiResults(
    offset: number,
    limit: number,
    order?: 'asc' | 'desc' | null,
    sortBy?: string | null,
    search?: string | null,
  ): Promise<{ data: AiResult[]; total: number }> {
    try {
      const result = await this.databaseService.executeQuery(
        'SELECT search_ai_results($1, $2, $3, $4, $5) as result',
        [search || '', limit, offset, sortBy || 'createdAt', order || 'desc'],
      );
      if (result?.length > 0 && result[0].result) {
        const parsedResult = result[0].result as {
          total: number;
          rows: AiResult[];
        };
        return {
          data: parsedResult.rows || [],
          total: parsedResult.total || 0,
        };
      }
      return { data: [], total: 0 };
    } catch (error) {
      this.logger.error(
        `Error calling search_ai_results RPC: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve AI results via RPC.',
      );
    }
  }

  async getAiMatches(
    offset: number,
    limit: number,
    order?: 'asc' | 'desc' | null,
    sortBy?: string | null,
    search?: string | null,
  ): Promise<{ data: AiResult[]; total: number }> {
    try {
      const result = await this.databaseService.executeQuery(
        'SELECT search_ai_matches($1, $2, $3, $4, $5) as result',
        [offset, limit, search || '', sortBy || 'created_at', order || 'desc'],
      );
      
      if (result?.length > 0 && result[0].result) {
        const parsedResult = result[0].result as {
          total: number;
          rows: AiResult[];
        };
        return {
          data: parsedResult.rows || [],
          total: parsedResult.total || 0,
        };
      }
      return { data: [], total: 0 };
    } catch (error) {
      this.logger.error(
        `Error calling search_ai_matches RPC: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve AI matches via RPC.',
      );
    }
  }

  async getAiMatchesCountByJobId(
    jobId: string,
    threshold: number,
  ): Promise<{ matches: number }> {
    try {
      const result = await this.databaseService.executeQuery(
        'SELECT count_high_similarity_for_job($1, $2) as match_count',
        [jobId, threshold],
      );
      if (
        result &&
        result.length > 0 &&
        typeof result[0].match_count === 'number'
      ) {
        return { matches: result[0].match_count };
      }
      this.logger.warn(
        `RPC count_high_similarity_for_job for job ${jobId} returned unexpected data or no count.`,
      );
      return { matches: 0 };
    } catch (error) {
      this.logger.error(
        `Error calling count_high_similarity_for_job RPC for job ${jobId}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve AI matches count for job via RPC.',
      );
    }
  }

  async getAiResultById(id: string): Promise<AiResult> {
    const result = await this.aiResultRepository.findOneBy({ id });
    if (!result) {
      throw new NotFoundException(`AI Result with ID ${id} not found.`);
    }
    return result;
  }

  async createAiResult(payload: AiResultPostPayload): Promise<AiResult> {
    try {
      const newResult = this.aiResultRepository.create(
        payload as Partial<AiResult>,
      );
      return await this.aiResultRepository.save(newResult);
    } catch (error) {
      this.logger.error(
        `Error creating AI Result: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to create AI Result.');
    }
  }

  async updateAiResult(
    id: string,
    payload: Partial<AiResultPostPayload>,
  ): Promise<AiResult> {
    const resultToUpdate = await this.aiResultRepository.preload({
      id: id,
      ...payload,
    });

    if (!resultToUpdate) {
      throw new NotFoundException(
        `AI Result with ID ${id} not found for update.`,
      );
    }

    try {
      return await this.aiResultRepository.save(resultToUpdate);
    } catch (error) {
      this.logger.error(
        `Error updating AI Result ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update AI Result.');
    }
  }

  async deleteAiResult(id: string): Promise<void> {
    const result = await this.aiResultRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(
        `AI Result with ID ${id} not found for deletion.`,
      );
    }
  }
}
