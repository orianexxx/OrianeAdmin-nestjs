import { IsString } from 'class-validator';

export class MediaFetchByIdDto {
  @IsString()
  id: string;
}

export class MediaFetchByCodeDto {
  @IsString()
  code: string;
}
