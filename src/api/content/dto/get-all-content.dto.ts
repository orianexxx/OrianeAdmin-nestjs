import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { InstaContent } from '../../../entities/content.entity';

export class GetAllContentDto {
  @IsEnum(['monitored', 'watched'])
  content_type: 'monitored' | 'watched';

  @IsInt()
  @Min(0)
  offset: number;

  @IsInt()
  @Min(1)
  limit: number;

  @IsOptional()
  @IsString()
  search?: string;
}

export class GetAllContentResponseDto {
  data: InstaContent[];
  total: number;
}
