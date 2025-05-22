import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsBase64,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SearchVideosHybridQueryDto {
  @ApiProperty({
    description: 'Text query for hybrid search.',
    example: 'sunset over mountains',
  })
  @IsString()
  @IsNotEmpty()
  q: string;

  @ApiPropertyOptional({
    description: 'Number of results to return (acts as k for k-NN).',
    default: 10,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number = 10;

  @ApiPropertyOptional({
    description: 'Number of candidates for k-NN search.',
    default: 100,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  num_candidates?: number = 100;
}

export class SearchVideosByUrlQueryDto {
  @ApiProperty({
    description: 'Public URL of the image to search with.',
    example: 'https://example.com/image.jpg',
  })
  @IsString()
  @IsNotEmpty()
  // TODO: Add @IsUrl() if you want to validate it's a URL: import { IsUrl } from 'class-validator';
  url: string;

  @ApiPropertyOptional({
    description: 'Number of similar results to return.',
    default: 10,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  k?: number = 10;

  @ApiPropertyOptional({
    description: 'Number of candidates for k-NN search.',
    default: 100,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numCandidates?: number = 100;

  @ApiPropertyOptional({
    description: 'Filter by platform (e.g., instagram).',
    example: 'instagram',
  })
  @IsOptional()
  @IsString()
  platform?: string;
}

export class SearchVideosByBase64BodyDto {
  @ApiProperty({
    description: 'Base64 encoded image data.',
    example: 'iVBORw0KGgoAAAANSUhEUgAAAAUA...',
  })
  @IsString()
  @IsNotEmpty()
  @IsBase64()
  b64: string;
}

export class SearchVideosByBase64QueryDto {
  @ApiPropertyOptional({
    description: 'Number of similar results to return.',
    default: 10,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  k?: number = 10;

  @ApiPropertyOptional({
    description: 'Number of candidates for k-NN search.',
    default: 100,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numCandidates?: number = 100;

  @ApiPropertyOptional({
    description: 'Filter by platform (e.g., instagram).',
    example: 'instagram',
  })
  @IsOptional()
  @IsString()
  platform?: string;
}
