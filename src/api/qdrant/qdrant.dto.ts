// src/qdrant/qdrant.dto.ts
import { IsString, IsOptional, IsInt, Min } from 'class-validator';

export class SearchByTextDto {
  @IsString()
  prompt: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  topK?: number = 10;
}

export class SearchByImageDto {
  @IsString()
  imageId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  topK?: number = 10;
}

export class SearchByVideoDto {
  @IsString()
  videoId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  topK?: number = 10;
}
