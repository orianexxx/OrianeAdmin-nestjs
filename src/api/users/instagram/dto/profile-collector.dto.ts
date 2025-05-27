import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class CollectProfileQueryDto {
  @ApiProperty({
    description: 'The username to collect the profile for.',
    example: 'instagram_user',
  })
  @IsString()
  @IsNotEmpty()
  username: string;
}
