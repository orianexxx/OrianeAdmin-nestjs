import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsArray,
  IsOptional,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  ArrayMaxSize,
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

export class BulkSearchAccountsDto {
  @ApiProperty({
    description: 'Array of keywords to search for (max 5 to prevent timeouts)',
    example: ['fashion', 'food', 'tennis', 'meme', 'news'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(5)
  keywords: string[];

  @ApiProperty({
    description: 'Number of results per keyword (max 100)',
    example: 100,
    default: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  countPerKeyword?: number = 100;

  @ApiProperty({
    description: 'Minimum follower count filter',
    example: 100,
    default: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minFollowers?: number = 100;

  @ApiProperty({
    description: 'Maximum days since last post',
    example: 30,
    default: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  maxDaysSinceLastPost?: number = 30;

  @ApiProperty({
    description: 'Whether to filter out private accounts',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  excludePrivateAccounts?: boolean = false;

  @ApiProperty({
    description:
      'Whether to check last post date (slower but more accurate filtering)',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  checkLastPostDate?: boolean = false;

  @ApiProperty({
    description: 'Whether to return results as CSV',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  returnAsCsv?: boolean = true;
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

export interface FilteredAccountResult {
  username: string;
  fullName: string;
  followerCount: number;
  isPrivate: boolean;
  isVerified: boolean;
  mediaCount: number;
  biography?: string;
  lastPostDate?: Date;
  keyword: string;
  passedFilters: boolean;
  rejectionReason?: string;
}

export interface BulkSearchResponse {
  totalKeywordsSearched: number;
  totalAccountsFound: number;
  totalAccountsFiltered: number;
  accountsAddedToWatchlist: number;
  accountsWithUpdatedTags: number;
  csvData?: string;
  results: FilteredAccountResult[];
  displayedResults?: FilteredAccountResult[]; // Limited results for JSON response
  totalResults: number; // Total results available
}
