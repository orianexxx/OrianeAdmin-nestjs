// src/ai-errors/ai-errors.service.ts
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
      // TypeORM no soporta ILIKE en una lista de columnas directamente como Supabase.
      // Debes construir condiciones OR para cada campo que quieras buscar.
      // Usamos los nombres de propiedad de la entidad.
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
        .orderBy('ai_error.createdAt', 'DESC') // createdAt es el nombre en la entidad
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
      // La entidad AiError tiene una columna 'jobId' y una relación 'relatedContent'
      // que usa 'jobId' como JoinColumn.
      // Al crear, TypeORM usará el valor de 'jobId' para la columna FK.
      const newError = this.aiErrorRepository.create({
        ...createAiErrorDto,
        // Si necesitas que el objeto relatedContent esté cargado en la respuesta,
        // podrías hacer: relatedContent: { id: createAiErrorDto.jobId } as InstaContent
        // Pero para simplemente guardar el FK, pasar jobId es suficiente.
      });
      return await this.aiErrorRepository.save(newError);
    } catch (error) {
      this.logger.error(
        `Error creating AI error: ${error.message}`,
        error.stack,
      );
      // Podrías verificar errores específicos de DB, como violación de FK si jobId no existe en InstaContent
      throw new InternalServerErrorException('Failed to create AI error.');
    }
  }

  async updateAiError(
    id: string,
    updateAiErrorDto: UpdateAiErrorDto,
  ): Promise<AiError> {
    // Opción 1: Usar `preload` para obtener y luego guardar (permite listeners y subscribers)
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

    // Opción 2: Usar `update` y luego `findOne` (más eficiente si no necesitas `preload` features)
    /*
    const updateResult = await this.aiErrorRepository.update(id, updateAiErrorDto);
    if (updateResult.affected === 0) {
      throw new NotFoundException(`AI Error with ID "${id}" not found.`);
    }
    return this.getAiErrorById(id); // Reutiliza el método para obtener el error actualizado
    */
  }

  async deleteAiError(id: string): Promise<void> {
    const result = await this.aiErrorRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException(`AI Error with ID "${id}" not found.`);
    }
  }
}
