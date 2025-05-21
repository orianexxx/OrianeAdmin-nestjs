// src/ai-errors/dto/ai-error.dto.ts
import { ApiProperty, PartialType } from '@nestjs/swagger';
import {
  IsString,
  IsUUID,
  IsOptional,
  IsInt,
  Min,
  IsNotEmpty,
} from 'class-validator';
import { AiError } from '../../../../entities/ai-errors.entity';
export class CreateAiErrorDto {
  @ApiProperty({
    description: 'El ID del InstaContent relacionado (job_id en la entidad).',
    example: 'a1b2c3d4-e5f6-7890-1234-567890abcdef',
  })
  @IsUUID()
  @IsNotEmpty()
  jobId: string;

  @ApiProperty({
    description: 'Identificador del vídeo que se estaba procesando.',
    example: 'video_shortcode_xyz',
  })
  @IsString()
  @IsNotEmpty()
  watchedVideo: string;

  @ApiProperty({
    description: 'Mensaje de error detallado.',
    example: 'Timeout al procesar el frame 123.',
  })
  @IsString()
  @IsNotEmpty()
  error_message: string;

  @ApiProperty({
    description: 'ID opcional de la ejecución específica del job.',
    example: 'b2c3d4e5-f6g7-8901-2345-678901bcdef0',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  jobRunId?: string;
}

export class UpdateAiErrorDto extends PartialType(CreateAiErrorDto) {}

export class GetAiErrorsQueryDto {
  @ApiProperty({
    description: 'Número de registros a omitir (para paginación).',
    required: false,
    default: 0,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @ApiProperty({
    description: 'Número máximo de registros a devolver.',
    required: false,
    default: 10,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number = 10;

  @ApiProperty({
    description: 'Término de búsqueda para filtrar errores.',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;
}

export class GetAiErrorsResponseDto {
  @ApiProperty({ type: () => [AiError] })
  data: AiError[];

  @ApiProperty()
  total: number;
}
