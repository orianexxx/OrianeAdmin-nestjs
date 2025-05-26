import { IsString } from 'class-validator';

export class GetPublishDateByCodeDto {
  @IsString()
  code: string;
}

export class GetPublishDateResponseDto {
  publishDate: Date | null;
}
