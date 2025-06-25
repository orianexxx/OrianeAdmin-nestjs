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

export class AddImageDto {
  @IsString()
  imageId: string;

  @IsString()
  imageUrl: string;
}

export class AddVideoDto {
  @IsString()
  videoId: string;

  @IsString()
  videoUrl: string;
}
