import { IsString, IsNumber, IsOptional, IsEnum } from 'class-validator';

export class GetFramesImageDto {
  @IsString()
  code: string;

  @IsNumber()
  frameNumber: number;

  @IsEnum(['instagram', 'tiktok'])
  @IsOptional()
  platform?: 'instagram' | 'tiktok' = 'instagram';

  @IsString()
  @IsOptional()
  extension?: string = 'jpg';
}
