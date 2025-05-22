import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiError } from '../../../entities/ai-errors.entity';
import {
  CreateAiErrorDto,
  UpdateAiErrorDto,
  GetAiErrorsQueryDto,
  GetAiErrorsResponseDto,
} from './dto/ai-errors.dto';

@Injectable()
export class AiErrorsService {
  private readonly logger = new Logger(AiErrorsService.name);

  constructor(
    @InjectRepository(AiError)
    private readonly aiErrorRepository: Repository<AiError>,
  ) {}

  async getAiErrors(
    queryDto: GetAiErrorsQueryDto,
  ): Promise<GetAiErrorsResponseDto> {
    const { offset = 0, limit = 10, search } = queryDto;

    const query = this.aiErrorRepository.createQueryBuilder('ai_error');

    if (search) {
      query.where(
        `(ai_error.id::text ILIKE :search OR 
          ai_error.jobId::text ILIKE :search OR 
          ai_error.jobRunId::text ILIKE :search OR 
          ai_error.watchedVideo ILIKE :search OR 
          ai_error.error_message ILIKE :search)`,
        { search: `%${search}%` },
      );
    }

    try {
      const [data, total] = await query
        .orderBy('ai_error.createdAt', 'DESC')
        .skip(offset)
        .take(limit)
        .getManyAndCount();

      return { data, total };
    } catch (error) {
      this.logger.error(
        `Error fetching AI errors: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve AI errors.');
    }
  }

  async getAiErrorById(id: string): Promise<AiError> {
    const error = await this.aiErrorRepository.findOne({ where: { id } });

    if (!error) {
      throw new NotFoundException(`AI Error with ID "${id}" not found.`);
    }
    return error;
  }

  async createAiError(createAiErrorDto: CreateAiErrorDto): Promise<AiError> {
    try {
      const newError = this.aiErrorRepository.create({
        ...createAiErrorDto,
      });
      return await this.aiErrorRepository.save(newError);
    } catch (error) {
      this.logger.error(
        `Error creating AI error: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to create AI error.');
    }
  }

  async updateAiError(
    id: string,
    updateAiErrorDto: UpdateAiErrorDto,
  ): Promise<AiError> {
    const errorToUpdate = await this.aiErrorRepository.preload({
      id: id,
      ...updateAiErrorDto,
    });

    if (!errorToUpdate) {
      throw new NotFoundException(
        `AI Error with ID "${id}" not found for update.`,
      );
    }

    try {
      return await this.aiErrorRepository.save(errorToUpdate);
    } catch (error) {
      this.logger.error(
        `Error updating AI error with ID ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update AI error.');
    }
  }

  async deleteAiError(id: string): Promise<void> {
    const result = await this.aiErrorRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException(`AI Error with ID "${id}" not found.`);
    }
  }
}
