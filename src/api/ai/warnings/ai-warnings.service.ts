// src/ai-warnings/ai-warnings.service.ts
import {
  Injectable,
  NotFoundException,
  InternalServerErrorException, // Using more specific NestJS exceptions
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { AiWarning } from '../../../entities/ai-warnings.entity';

// For AiWarningPost, using Partial<AiWarning> as a stand-in.
// This implies all fields required for creation are properties of AiWarning.
// Omit id and createdAt as they are auto-generated or set.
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
    // Using AiWarning entity for data array
    try {
      const queryBuilder =
        this.aiWarningRepository.createQueryBuilder('warning');

      if (search) {
        // Applying ILIKE search across multiple relevant fields
        // Note: Searching UUID fields (id, jobId, jobRunId) with ILIKE might not be standard
        // unless they are cast to text in the query or your DB supports it well.
        // For UUIDs, exact match is usually better if that's the search intent.
        // Assuming search is for text fields primarily.
        queryBuilder.where(
          new Brackets((qb) => {
            // Brackets ensure OR conditions are grouped
            qb.where('warning.id::text ILIKE :search', {
              search: `%${search}%`,
            }) // Cast UUID to text for ILIKE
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
        .orderBy('warning.createdAt', 'DESC') // Order by createdAt descending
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
    // Renamed from getAiWarning
    // We assume id is a UUID based on PrimaryGeneratedColumn('uuid')
    const warning = await this.aiWarningRepository.findOneBy({ id });
    if (!warning) {
      // Original code used error.code 'PGRST116' for Supabase,
      // TypeORM findOneBy simply returns null if not found.
      throw new NotFoundException(`AI Warning with ID ${id} not found.`);
    }
    return warning;
  }

  async createAiWarning(payload: AiWarningPostPayload): Promise<AiWarning> {
    // Renamed from postAiWarning
    // The payload should match AiWarningPost (all AiWarning fields except id, createdAt, and relation objects)
    try {
      // TypeORM's create method maps known properties from the payload to the entity.
      const newWarning = this.aiWarningRepository.create(
        payload as Partial<AiWarning>,
      );
      return await this.aiWarningRepository.save(newWarning);
    } catch (error: any) {
      this.logger.error(
        `Error creating AI Warning: ${error.message}`,
        error.stack,
      );
      // Add more specific error handling if needed (e.g., for foreign key violations)
      throw new InternalServerErrorException('Failed to create AI Warning.');
    }
  }

  async updateAiWarning(
    id: string,
    payload: Partial<AiWarningPostPayload>,
  ): Promise<AiWarning> {
    // Renamed from putAiWarning
    // For a PUT-like behavior (full update of allowed fields), preload is good.
    // The payload should contain all fields intended for update.
    // We exclude id and createdAt from being directly updatable via payload.
    const warningToUpdate = await this.aiWarningRepository.preload({
      id: id, // Identify the record to update
      ...payload, // Apply changes from the payload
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
    // Original method didn't throw error on failure to delete if not found,
    // but throwing NotFoundException is standard RESTful behavior.
  }
}
