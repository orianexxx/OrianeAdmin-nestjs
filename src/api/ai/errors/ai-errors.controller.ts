import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe, // Para validar que el ID sea un UUID
  ValidationPipe, // Para validar los DTOs (puede ser global)
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AiErrorsService } from './ai-errors.service';
import {
  CreateAiErrorDto,
  UpdateAiErrorDto,
  GetAiErrorsQueryDto,
  GetAiErrorsResponseDto,
} from './dto/ai-errors.dto';
import { AiError } from '../../../entities/ai-errors.entity';

@ApiTags('AI Errors')
@Controller('ai-errors')
export class AiErrorsController {
  constructor(private readonly aiErrorsService: AiErrorsService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener una lista paginada de errores de IA' })
  @ApiResponse({
    status: 200,
    description: 'Lista de errores de IA y el total.',
    type: GetAiErrorsResponseDto,
  })
  async getAiErrors(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    ) // Valida y transforma el DTO
    queryDto: GetAiErrorsQueryDto,
  ): Promise<GetAiErrorsResponseDto> {
    return this.aiErrorsService.getAiErrors(queryDto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un error de IA por su ID' })
  @ApiParam({
    name: 'id',
    description: 'El UUID del error de IA',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'El error de IA encontrado.',
    type: AiError,
  })
  @ApiResponse({ status: 404, description: 'Error de IA no encontrado.' })
  async getAiErrorById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiError> {
    return this.aiErrorsService.getAiErrorById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear un nuevo error de IA' })
  @ApiResponse({
    status: 201,
    description: 'El error de IA ha sido creado exitosamente.',
    type: AiError,
  })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos.' })
  async createAiError(
    @Body(ValidationPipe) createAiErrorDto: CreateAiErrorDto,
  ): Promise<AiError> {
    return this.aiErrorsService.createAiError(createAiErrorDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualizar un error de IA existente' })
  @ApiParam({
    name: 'id',
    description: 'El UUID del error de IA a actualizar',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'El error de IA ha sido actualizado exitosamente.',
    type: AiError,
  })
  @ApiResponse({ status: 404, description: 'Error de IA no encontrado.' })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos.' })
  async updateAiError(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateAiErrorDto: UpdateAiErrorDto,
  ): Promise<AiError> {
    // El servicio se encarga de la lógica de encontrar y actualizar
    return this.aiErrorsService.updateAiError(id, updateAiErrorDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT) // Estándar para DELETE exitoso sin contenido de respuesta
  @ApiOperation({ summary: 'Eliminar un error de IA por su ID' })
  @ApiParam({
    name: 'id',
    description: 'El UUID del error de IA a eliminar',
    type: String,
  })
  @ApiResponse({
    status: 204,
    description: 'El error de IA ha sido eliminado exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Error de IA no encontrado.' })
  async deleteAiError(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.aiErrorsService.deleteAiError(id);
    // No es necesario devolver un mensaje aquí si se usa HttpStatus.NO_CONTENT.
    // Si prefieres devolver un mensaje, cambia HttpCode y el tipo de retorno.
    // return { message: `Error with ID ${id} has been deleted` };
  }
}
