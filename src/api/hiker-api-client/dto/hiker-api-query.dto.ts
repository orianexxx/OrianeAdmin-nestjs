import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsNotEmpty, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

export class GetUserMediaParamsDto {
  @ApiProperty({ description: "User's unique ID", required: true })
  @IsString()
  @IsNotEmpty()
  user_id: string;

  @ApiProperty({ description: 'Page ID for pagination', required: false })
  @IsString()
  @IsOptional()
  page_id?: string;
}

export class GetUserFollowsParamsDto {
  @ApiProperty({ description: "User's unique ID", required: true })
  @IsString()
  @IsNotEmpty()
  user_id: string;

  @ApiProperty({
    description: 'Amount of records to fetch',
    required: false,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;
}

export class GetMediaCommentsParamsDto {
  @ApiProperty({ description: "Media's unique ID", required: true })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiProperty({ description: 'Page ID for pagination', required: false })
  @IsString()
  @IsOptional()
  page_id?: string;
}
