import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class RunUserScrapingDto {
  @ApiProperty({
    description: 'The username to process.',
    example: 'instagram_user',
  })
  @IsString()
  @IsNotEmpty()
  username: string;
}
