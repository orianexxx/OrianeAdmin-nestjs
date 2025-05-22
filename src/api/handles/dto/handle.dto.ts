// src/handles/dto/handle.dto.ts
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
import { UserPriority } from '../../../entities/oriane-user.entity'; // Assuming UserPriority is exported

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
  priority: UserPriority; // Use the exported type

  @ApiProperty({
    example: 'production',
    description: 'Environment for the user',
  })
  @IsString()
  @IsNotEmpty()
  environment: string;

  // is_creator was part of the original addUser service logic's payload
  // It might be implicitly set or could be an optional param.
  // For now, not including it in the DTO as the controller didn't explicitly require it from body.
  // If it IS needed:
  // @ApiProperty({ example: true, description: 'Is the user a creator?', required: false })
  // @IsBoolean()
  // @IsOptional()
  // isCreator?: boolean;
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
  // Properties that can be updated, all optional
  @ApiProperty({ example: 'new_username', required: false })
  @IsString()
  @IsOptional()
  username?: string;

  // check_frequency was in your example, but not used in controller's updates object.
  // If needed:
  // @ApiProperty({ example: 43200, required: false })
  // @IsInt()
  // @Min(1) // Example validation
  // @IsOptional()
  // checkFrequency?: number;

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

  // We'll use UpdateHandlePayloadDto for the 'updates' object,
  // but Swagger might need a more direct definition if ValidateNested is not used.
  // For simplicity in @ApiBody, often a flat structure or explicit sub-schema is easier.
  // However, using a nested DTO is cleaner for validation if `updates` is an object.
  // Let's match your current controller body structure for updates.
  // The controller had: @Body('updates') updates: { username?, check_frequency?, priority?, is_creator?, is_watched? }
  // So, we'll make the 'updates' part match that more directly.
}

export class DeactivateHandleDto {
  // Your controller used @Body('id') id: string for deactivate/activate.
  // If OrianeUser PK is username, this should be username.
  // I'll assume 'id' here refers to the 'username' for now as per prior discussion on OrianeUser PK.
  // If OrianeUser has a separate UUID 'id', then this should be a UUID.
  @ApiProperty({
    example: 'user_to_deactivate',
    description: 'Username of the handle to deactivate',
  })
  @IsString()
  @IsNotEmpty()
  username: string; // Changed from 'id' to 'username' based on OrianeUser PK
}

export class ActivateHandleDto {
  @ApiProperty({
    example: 'user_to_activate',
    description: 'Username of the handle to activate',
  })
  @IsString()
  @IsNotEmpty()
  username: string; // Changed from 'id' to 'username'
}

// Query DTO for getHandles
export class GetHandlesQueryDto {
  @ApiProperty({
    required: false,
    default: 'dev',
    description: 'Environment filter',
  })
  @IsOptional()
  @IsString()
  environment?: string = 'dev';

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

  // filters: ApiFilter[] is complex for a query DTO if passed as a single query string.
  // Usually, filters are passed as multiple query parameters or a JSON string that needs parsing.
  // For now, I'll assume 'filters' might be a JSON string that needs to be parsed in the controller,
  // or individual filter fields would be separate query params.
  // The current controller just passes it through.
  @ApiProperty({
    description:
      'JSON string of ApiFilter[] or leave for service to handle undefined',
    required: false,
  })
  @IsOptional()
  @IsString() // Assuming it might be passed as a JSON string
  filters?: string; // Or ApiFilter[] if you have a custom pipe to parse it
}

// Query DTO for getVideoCodesByUsername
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

// Query DTO for getAllVideoCodes
export class GetAllVideoCodesQueryDto {
  @ApiProperty({
    enum: ['users', 'watched'],
    description: "'users' for creators, 'watched' for watched users",
  })
  @IsEnum(['users', 'watched'])
  user_type: 'users' | 'watched';
}
