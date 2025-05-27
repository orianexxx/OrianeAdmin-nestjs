import { IsString, IsUrl } from 'class-validator';

export class AddMonitoredContentDto {
  @IsUrl()
  url: string;

  @IsString()
  username: string;
}

export class AddMonitoredContentResponseDto {
  success: boolean;
  message: string;
}
