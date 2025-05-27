import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { AiWarning } from '../../../entities/ai-warnings.entity';

type AiWarningPostPayload = Omit<
  AiWarning,
  'id' | 'createdAt' | 'aiJob' | 'aiJobsRun'
>;

@Injectable()
export class AiWarningsService {
  private readonly logger = new Logger(AiWarningsService.name);

  constructor(
    @InjectRepository(AiWarning)
    private readonly aiWarningRepository: Repository<AiWarning>,
  ) {}

  async getAiWarnings(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiWarning[]; total: number }> {
    try {
      const queryBuilder =
        this.aiWarningRepository.createQueryBuilder('warning');

      if (search) {
        // TODO: Applying ILIKE search across multiple relevant fields
        // Note: Searching UUID fields (id, jobId, jobRunId) with ILIKE might not be standard
        // unless they are cast to text in the query or your DB supports it well.
        // For UUIDs, exact match is usually better if that's the search intent.
        // Assuming search is for text fields primarily.
        queryBuilder.where(
          new Brackets((qb) => {
            qb.where('warning.id::text ILIKE :search', {
              search: `%${search}%`,
            })
              .orWhere('warning.jobId::text ILIKE :search', {
                search: `%${search}%`,
              })
              .orWhere('warning.jobRunId::text ILIKE :search', {
                search: `%${search}%`,
              })
              .orWhere('warning.watchedVideo ILIKE :search', {
                search: `%${search}%`,
              })
              .orWhere('warning.warningMessage ILIKE :search', {
                search: `%${search}%`,
              });
          }),
        );
      }

      const [data, total] = await queryBuilder
        .orderBy('warning.createdAt', 'DESC')
        .skip(offset)
        .take(limit)
        .getManyAndCount();

      return { data, total };
    } catch (error: any) {
      this.logger.error(
        `Error fetching AI warnings: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve AI warnings.');
    }
  }

  async getAiWarningById(id: string): Promise<AiWarning> {
    const warning = await this.aiWarningRepository.findOneBy({ id });
    if (!warning) {
      throw new NotFoundException(`AI Warning with ID ${id} not found.`);
    }
    return warning;
  }

  async createAiWarning(payload: AiWarningPostPayload): Promise<AiWarning> {
    try {
      const newWarning = this.aiWarningRepository.create(
        payload as Partial<AiWarning>,
      );
      return await this.aiWarningRepository.save(newWarning);
    } catch (error: any) {
      this.logger.error(
        `Error creating AI Warning: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to create AI Warning.');
    }
  }

  async updateAiWarning(
    id: string,
    payload: Partial<AiWarningPostPayload>,
  ): Promise<AiWarning> {
    const warningToUpdate = await this.aiWarningRepository.preload({
      id: id,
      ...payload,
    });

    if (!warningToUpdate) {
      throw new NotFoundException(
        `AI Warning with ID ${id} not found for update.`,
      );
    }

    try {
      return await this.aiWarningRepository.save(warningToUpdate);
    } catch (error: any) {
      this.logger.error(
        `Error updating AI Warning ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update AI Warning.');
    }
  }

  async deleteAiWarning(id: string): Promise<void> {
    const result = await this.aiWarningRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(
        `AI Warning with ID ${id} not found for deletion.`,
      );
    }
  }
}
