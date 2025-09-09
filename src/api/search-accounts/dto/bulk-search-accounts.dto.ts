import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SearchAccountJobStatus } from '../../../entities/search-account-job.entity';

export class BulkSearchAccountsDto {
  @ApiProperty({
    description: 'Array of keywords to search for accounts',
    example: ['fashion', 'food', 'tennis', 'meme', 'news'],
    minItems: 1,
    maxItems: 10000,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10000)
  @IsString({ each: true })
  keywords: string[];

  @ApiProperty({
    description: 'Number of results to return per keyword (max 1000)',
    example: 100,
    default: 100,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  resultsPerKeyword?: number = 100;

  @ApiProperty({
    description: 'Minimum follower count filter',
    example: 10000,
    default: 10000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minFollowers?: number = 10000;

  @ApiProperty({
    description: 'Maximum follower count filter (optional upper limit)',
    example: 100000000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  maxFollowers?: number;

  @ApiProperty({
    description: 'Minimum posts in the last 30 days (checks recent activity)',
    example: 1,
    default: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPostsInLastMonth?: number = 1;

  @ApiProperty({
    description: 'Only include verified accounts',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  requireVerified?: boolean = false;

  @ApiProperty({
    description: 'Only include business accounts',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  requireBusiness?: boolean = false;

  @ApiProperty({
    description: 'Include private accounts in results',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  includePrivateAccounts?: boolean = false;
}

export class BulkSearchResponseDto {
  @ApiProperty({
    description: 'Unique identifier for the bulk search job',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  searchAccountsId: string;

  @ApiProperty({
    description: 'Current status of the job',
    enum: SearchAccountJobStatus,
  })
  status: SearchAccountJobStatus;

  @ApiProperty({
    description: 'Total number of keywords to process',
    example: 5,
  })
  totalKeywords: number;

  @ApiProperty({
    description: 'Estimated processing time in minutes',
    example: 15,
  })
  estimatedTimeMinutes: number;

  @ApiProperty({
    description: 'Success message',
    example: 'Bulk search job started successfully',
  })
  message: string;
}

export class SearchJobStatusDto {
  @ApiProperty({
    description: 'Unique identifier for the bulk search job',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  searchAccountsId: string;

  @ApiProperty({
    description: 'Current status of the job',
    enum: SearchAccountJobStatus,
  })
  status: SearchAccountJobStatus;

  @ApiProperty({
    description: 'Job creation timestamp',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Job start timestamp',
    required: false,
  })
  startedAt?: Date;

  @ApiProperty({
    description: 'Job completion timestamp',
    required: false,
  })
  completedAt?: Date;

  @ApiProperty({
    description: 'Total number of keywords to process',
    example: 5,
  })
  totalKeywords: number;

  @ApiProperty({
    description: 'Number of keywords processed',
    example: 3,
  })
  processedKeywords: number;

  @ApiProperty({
    description: 'Total accounts found across all keywords',
    example: 1500,
  })
  totalFoundAccounts: number;

  @ApiProperty({
    description: 'Number of accounts that passed filters',
    example: 243,
  })
  filteredAccounts: number;

  @ApiProperty({
    description: 'URL to download CSV file when job is completed',
    required: false,
  })
  csvFileUrl?: string;

  @ApiProperty({
    description: 'Progress percentage (0-100)',
    example: 60,
  })
  progressPercentage: number;

  @ApiProperty({
    description: 'Error message if job failed',
    required: false,
  })
  errorMessage?: string;

  @ApiProperty({
    description: 'Estimated time remaining in minutes',
    required: false,
  })
  estimatedTimeRemainingMinutes?: number;
}

export class CsvSearchAccountsDto {
  @ApiProperty({
    description: 'Number of results to return per keyword (max 1000)',
    example: 100,
    default: 100,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  resultsPerKeyword?: number = 100;

  @ApiProperty({
    description: 'Minimum follower count filter',
    example: 10000,
    default: 10000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minFollowers?: number = 10000;

  @ApiProperty({
    description: 'Maximum follower count filter (optional upper limit)',
    example: 100000000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  maxFollowers?: number;

  @ApiProperty({
    description: 'Minimum posts in the last 30 days (checks recent activity)',
    example: 1,
    default: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPostsInLastMonth?: number = 1;

  @ApiProperty({
    description: 'Only include verified accounts',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  requireVerified?: boolean = false;

  @ApiProperty({
    description: 'Only include business accounts',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  requireBusiness?: boolean = false;

  @ApiProperty({
    description: 'Include private accounts in results',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includePrivateAccounts?: boolean = false;
}

export interface FilteredAccountData {
  keyword: string;
  username: string;
  userPk: string;
  fullName: string;
  followerCount: number;
  followingCount: number;
  mediaCount: number;
  isVerified: boolean;
  isBusiness: boolean;
  category: string;
  biography: string;
  externalUrl: string;
}
