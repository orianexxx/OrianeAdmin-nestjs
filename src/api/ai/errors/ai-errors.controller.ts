import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  ValidationPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AiErrorsService } from './ai-errors.service';
import {
  CreateAiErrorDto,
  UpdateAiErrorDto,
  GetAiErrorsQueryDto,
  GetAiErrorsResponseDto,
} from './dto/ai-errors.dto';
import { AiError } from '../../../entities/ai-errors.entity';

@ApiTags('AI Errors')
@ApiBearerAuth()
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
    )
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
    return this.aiErrorsService.updateAiError(id, updateAiErrorDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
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
  }
}
