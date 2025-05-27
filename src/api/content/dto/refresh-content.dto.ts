import { IsString } from 'class-validator';

export class RefreshContentByCodeDto {
  @IsString()
  code: string;
}

export class RefreshContentResponseDto {
  success: boolean;
  message: string;
}
