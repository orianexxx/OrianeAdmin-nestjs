// src/insta-profiles/dto/insta-profile.dto.ts

import { ApiProperty, PartialType } from '@nestjs/swagger'; // Removed OmitType for Create
import {
  IsString,
  IsUUID,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  IsDateString,
  IsEmail,
  IsUrl,
  IsNotEmpty, // Added for required fields
  IsNumber,
  Max,
} from 'class-validator';
// Import UserPriority if it's defined elsewhere and used by InstaProfile or related DTOs
// import { UserPriority } from '../../entities/oriane-user.entity';

// DTO for creating an InstaProfile
export class CreateInstaProfileDto {
  @ApiProperty({
    example: 'new_ig_user',
    description: 'Instagram username (must be unique)',
  })
  @IsString()
  @IsNotEmpty() // Username is typically required for creation
  username: string;

  @ApiProperty({
    example: 'instagram',
    description: 'Platform identifier',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  platform: string | null; // Allows null, and @IsOptional allows it to be omitted

  @ApiProperty({
    example: false,
    description: 'Is the account verified?',
    required: false,
    nullable: true,
  })
  @IsBoolean()
  @IsOptional()
  isVerified: boolean | null;

  @ApiProperty({
    example: 'Bio of the user.',
    description: 'User biography',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  biography: string | null;

  @ApiProperty({
    example: 'https://example.com/pic.jpg',
    description: 'URL to profile picture',
    required: false,
    nullable: true,
  })
  @IsUrl()
  @IsOptional()
  profilePic: string | null;

  @ApiProperty({
    example: 1000,
    description: 'Number of followers',
    required: false,
    nullable: true,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  followersCount: number | null;

  @ApiProperty({
    example: 100,
    description: 'Number of accounts followed',
    required: false,
    nullable: true,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  followingCount: number | null;

  @ApiProperty({
    example: 0.05,
    description: 'Engagement rate',
    required: false,
    nullable: true,
    type: 'number',
    format: 'double',
  })
  @IsNumber()
  @Min(0)
  @Max(1) // Assuming engagement rate is between 0 and 1
  @IsOptional()
  engagementRate: number | null;

  @ApiProperty({
    example: 150,
    description: 'Average likes per post',
    required: false,
    nullable: true,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  averageLikes: number | null;

  @ApiProperty({
    example: 10,
    description: 'Average comments per post',
    required: false,
    nullable: true,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  averageComments: number | null;

  @ApiProperty({
    example: 'CREATOR',
    description: 'Type of account',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  accountType: string | null;

  @ApiProperty({
    example: true,
    description: 'Is it a business account?',
    required: false,
    nullable: true,
  })
  @IsBoolean()
  @IsOptional()
  isBusinessAccount: boolean | null;

  @ApiProperty({
    example: 'Art',
    description: 'Category of the account',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  category: string | null;

  @ApiProperty({
    example: 'https://linktr.ee/user',
    description: 'External URL in bio',
    required: false,
    nullable: true,
  })
  @IsUrl()
  @IsOptional()
  externalUrl: string | null;

  @ApiProperty({
    example: 'user@example.com',
    description: 'Public email address',
    required: false,
    nullable: true,
  })
  @IsEmail()
  @IsOptional()
  publicEmail: string | null;

  @ApiProperty({
    example: '2023-01-15T10:00:00Z',
    description: 'Date of the last post',
    required: false,
    nullable: true,
  })
  @IsDateString()
  @IsOptional()
  lastPostDate: Date | null;

  @ApiProperty({
    example: 'ref123',
    description: 'Internal account reference',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  accountRef: string | null;

  @ApiProperty({
    example: true,
    description: 'Is this profile being tracked?',
    required: false,
    nullable: true,
  })
  @IsBoolean()
  @IsOptional()
  isTracked: boolean | null;

  @ApiProperty({
    example: false,
    description: 'Has this profile been onboarded?',
    required: false,
    nullable: true,
  })
  @IsBoolean()
  @IsOptional()
  isOnboarded: boolean | null;

  @ApiProperty({
    example: 'John Doe',
    description: 'Full name of the user',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  fullName: string | null;

  @ApiProperty({
    example: false,
    description: 'Is the account private?',
    required: false,
    nullable: true,
  })
  @IsBoolean()
  @IsOptional()
  isPrivate: boolean | null;

  @ApiProperty({
    example: 50,
    description: 'Total media count',
    required: false,
    nullable: true,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  mediaCount: number | null;

  @ApiProperty({
    description: 'Associated OrianeUser ID (UUID).',
    required: false,
    nullable: true,
  })
  @IsUUID()
  @IsOptional()
  orianeUserId: string | null;

  @ApiProperty({
    description: 'Platform specific User ID.',
    required: false,
    nullable: true,
  })
  @IsString() // Or IsNumber if it's a numeric ID from the platform
  @IsOptional()
  userId: string | null;

  // Note: 'createdAt', 'updatedAt', 'lastUpdated' are typically managed by the database or TypeORM decorators
  // and should not be part of the creation DTO.
  // Relations like 'orianeUser' (object) and 'contents' are also not part of a simple creation DTO;
  // 'orianeUserId' is used to link.
}

// DTO for updating an InstaProfile (all fields optional)
// PartialType makes all fields from CreateInstaProfileDto optional
export class UpdateInstaProfileDto extends PartialType(CreateInstaProfileDto) {}

// Query DTO for getAllProfiles (from previous response, ensure Type is imported if used)
import { Type } from 'class-transformer'; // Make sure this is imported

export class GetInstaProfilesQueryDto {
  @ApiProperty({
    description:
      "Filter by 'isCreator' status. (Note: 'isCreator' is not on InstaProfile entity, this might need adjustment based on where this data lives, e.g., linked OrianeUser)",
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isCreator?: boolean;

  @ApiProperty({
    description: 'Number of records to skip.',
    required: false,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @ApiProperty({
    description: 'Maximum number of records to return.',
    required: false,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;
}

// Basic response DTO (from previous response)
import { OmitType } from '@nestjs/swagger'; // Ensure OmitType is imported if used here
import { InstaProfile } from '../../../../entities/insta-profiles.entity';

export class InstaProfileResponseDto extends OmitType(InstaProfile, [
  'orianeUser',
  'contents',
] as const) {}
