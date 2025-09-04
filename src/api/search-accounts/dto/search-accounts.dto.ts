import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SearchAccountsByKeywordDto {
  @ApiProperty({
    description: 'Keyword to search for accounts',
    example: 'fashion',
  })
  @IsString()
  keyword: string;

  @ApiProperty({
    description: 'Number of results to return (max 100)',
    example: 100,
    default: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  count?: number = 100;
}

export interface SearchAccountResult {
  user: {
    pk: string;
    username: string;
    full_name: string;
    is_private: boolean;
    profile_pic_url?: string;
    is_verified: boolean;
    media_count: number;
    follower_count: number;
    following_count: number;
    biography?: string;
    external_url?: string;
    account_type?: string;
    is_business: boolean;
    category?: string;
  };
}