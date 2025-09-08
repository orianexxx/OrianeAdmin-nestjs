import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { UserPriority } from '../../../entities/oriane-user.entity';

export class AddUserDto {
  @ApiProperty({
    example: 'john_doe',
    description: 'Username of the user to add',
  })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({
    example: 'medium',
    enum: ['low', 'medium', 'high'],
    description: 'Priority for the user',
  })
  @IsEnum(['low', 'medium', 'high'])
  priority: UserPriority;

  @ApiProperty({
    example: 'production',
    description: 'Environment for the user (optional)',
    required: false,
  })
  @IsString()
  @IsOptional()
  environment?: string;
}

export class AddWatchedHandleDto {
  @ApiProperty({
    example: 'jane_doe',
    description: 'Username of the watched handle to add',
  })
  @IsString()
  @IsNotEmpty()
  username: string;
}

export class UpdateHandlePayloadDto {
  @ApiProperty({ example: 'new_username', required: false })
  @IsString()
  @IsOptional()
  username?: string;

  @ApiProperty({
    example: 'high',
    enum: ['low', 'medium', 'high'],
    required: false,
  })
  @IsEnum(['low', 'medium', 'high'])
  @IsOptional()
  priority?: UserPriority;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isCreator?: boolean;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isWatched?: boolean;
}
export class UpdateHandleDto {
  @ApiProperty({
    example: 'current_username',
    description: 'The current username of the handle to update',
  })
  @IsString()
  @IsNotEmpty()
  currentUsername: string;
}

export class DeactivateHandleDto {
  @ApiProperty({
    example: 'user_to_deactivate',
    description: 'Username of the handle to deactivate',
  })
  @IsString()
  @IsNotEmpty()
  username: string;
}

export class ActivateHandleDto {
  @ApiProperty({
    example: 'user_to_activate',
    description: 'Username of the handle to activate',
  })
  @IsString()
  @IsNotEmpty()
  username: string;
}
export class GetHandlesQueryDto {
  @ApiProperty({
    required: false,
    description: 'Environment filter (optional - if not provided, searches all environments)',
  })
  @IsOptional()
  @IsString()
  environment?: string;

  @ApiProperty({
    required: false,
    default: 'users',
    enum: ['users', 'watched'],
    description: "'users' for creators, 'watched' for watched users",
  })
  @IsOptional()
  @IsEnum(['users', 'watched'])
  user_type?: 'users' | 'watched' = 'users';

  @ApiProperty({
    required: false,
    default: 0,
    type: Number,
    description: 'Offset for pagination',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @ApiProperty({
    required: false,
    default: 50,
    type: Number,
    description: 'Limit for pagination',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 50;

  @ApiProperty({ required: false, description: 'Search term for username' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({
    description:
      'JSON string of ApiFilter[] or leave for service to handle undefined',
    required: false,
  })
  @IsOptional()
  @IsString()
  filters?: string;
}

export class GetVideoCodesQueryDto {
  @ApiProperty({
    enum: ['users', 'watched'],
    description: "'users' for creators, 'watched' for watched users",
  })
  @IsEnum(['users', 'watched'])
  user_type: 'users' | 'watched';

  @ApiProperty({
    required: false,
    default: 0,
    type: Number,
    description: 'Offset for pagination of username groups',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @ApiProperty({
    required: false,
    default: 50,
    type: Number,
    description: 'Limit for pagination of username groups',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 50;

  @ApiProperty({ required: false, description: 'Search term for username' })
  @IsOptional()
  @IsString()
  search?: string;
}
export class GetAllVideoCodesQueryDto {
  @ApiProperty({
    enum: ['users', 'watched'],
    description: "'users' for creators, 'watched' for watched users",
  })
  @IsEnum(['users', 'watched'])
  user_type: 'users' | 'watched';
}
