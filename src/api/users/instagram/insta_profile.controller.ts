/* eslint-disable @typescript-eslint/no-unused-vars */
// src/insta-profiles/insta-profiles.controller.ts
import {
  Controller,
  Get,
  Post,
  Put, // Or Patch, depending on update semantics
  Delete,
  Body,
  Param,
  Query,
  ValidationPipe,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { InstaProfilesService } from './insta_profile.service'; // Adjust path if necessary
// Ensure correct path to your entities if used in response types directly
// import { InstaProfile } from '../../entities/insta-profile.entity';
import {
  CreateInstaProfileDto,
  UpdateInstaProfileDto, // This is PartialType(CreateInstaProfileDto)
  GetInstaProfilesQueryDto,
  InstaProfileResponseDto, // DTO for responses to control exposed fields
} from './dto/insta-profile.dto'; // Adjust path to your DTO file

@ApiTags('Instagram Profiles')
@Controller('profiles/instagram') // Using the path from your previous controller version
export class InstaProfilesController {
  private readonly logger = new Logger(InstaProfilesController.name);

  constructor(private readonly profilesService: InstaProfilesService) {}

  @Get()
  @ApiOperation({ summary: 'Get all Instagram profiles, optionally filtered.' })
  @ApiResponse({
    status: 200,
    description: 'List of Instagram profiles.',
    type: [InstaProfileResponseDto],
  })
  async getAllProfiles(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: GetInstaProfilesQueryDto,
  ): Promise<InstaProfileResponseDto[]> {
    this.logger.log(
      `Workspaceing all profiles. Query: ${JSON.stringify(queryDto)}`,
    );
    // The service's getAllProfiles needs to handle the isCreator filter logic correctly.
    // The DTO includes offset and limit, which the service method should ideally accept.
    // For now, passing only isCreator as per current service signature.
    // TODO: Update service method getAllProfiles to accept pagination from queryDto
    const profiles = await this.profilesService.getAllProfiles(
      queryDto.isCreator,
    );

    // Map to response DTO to ensure consistent output and exclude sensitive/unwanted fields
    return profiles.map((p) => {
      const { orianeUser: _orianeUser, contents: _contents, ...response } = p; // Exclude relations
      return response as InstaProfileResponseDto; // Cast to the response DTO
    });
  }

  // Disambiguated paths for fetching by username vs. ID
  @Get('by-username/:username')
  @ApiOperation({ summary: 'Get a specific Instagram profile by username.' })
  @ApiParam({
    name: 'username',
    description: 'Instagram username',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Instagram profile data.',
    type: InstaProfileResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  async getProfileByUsername(
    @Param('username') username: string,
  ): Promise<InstaProfileResponseDto> {
    this.logger.log(`Workspaceing profile for username: ${username}`);
    const profile = await this.profilesService.getProfileByUsername(username);
    const {
      orianeUser: _orianeUser,
      contents: _contents,
      ...response
    } = profile; // Exclude relations
    return response as InstaProfileResponseDto;
  }

  @Get('by-id/:id')
  @ApiOperation({
    summary: 'Get a specific Instagram profile by its database ID.',
  })
  @ApiParam({
    name: 'id',
    description: 'Profile UUID',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({
    status: 200,
    description: 'Instagram profile data.',
    type: InstaProfileResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  async getProfileById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InstaProfileResponseDto> {
    this.logger.log(`Workspaceing profile for ID: ${id}`);
    const profile = await this.profilesService.getProfileById(id);
    const {
      orianeUser: _orianeUser,
      contents: _contents,
      ...response
    } = profile; // Exclude relations
    return response as InstaProfileResponseDto;
  }

  @Post()
  @ApiOperation({ summary: 'Create a new Instagram profile.' })
  @ApiBody({ type: CreateInstaProfileDto })
  @ApiResponse({
    status: 201,
    description: 'Profile created successfully.',
    type: InstaProfileResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid input data.' })
  @ApiResponse({
    status: 409,
    description: 'Profile with this username already exists.',
  })
  async createProfile(
    @Body(ValidationPipe) createProfileDto: CreateInstaProfileDto,
  ): Promise<InstaProfileResponseDto> {
    this.logger.log(
      `Attempting to create profile for username: ${createProfileDto.username}`,
    );
    const profile = await this.profilesService.createProfile(createProfileDto);
    const {
      orianeUser: _orianeUser,
      contents: _contents,
      ...response
    } = profile; // Exclude relations
    return response as InstaProfileResponseDto;
  }

  @Put(':id') // PUT is typically for full replacement
  @ApiOperation({
    summary: 'Update/Replace an existing Instagram profile by ID.',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the profile to update',
    type: String,
    format: 'uuid',
  })
  @ApiBody({ type: CreateInstaProfileDto }) // For PUT, often uses the same DTO as create for full replacement
  @ApiResponse({
    status: 200,
    description: 'Profile updated successfully.',
    type: InstaProfileResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @ApiResponse({ status: 400, description: 'Invalid input data.' })
  @ApiResponse({
    status: 409,
    description: 'Conflict (e.g. username already taken).',
  })
  async updateProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ValidationPipe) updateData: UpdateInstaProfileDto, // Using CreateInstaProfileDto for full update behavior
  ): Promise<InstaProfileResponseDto> {
    this.logger.log(`Attempting to update profile with ID: ${id}`);
    // The service's updateProfile method expects a partial payload (InstaProfileUpdatePayload).
    // If PUT is for full replacement with CreateInstaProfileDto, ensure service can handle it
    // or map it to the partial type if necessary.
    // Assuming service's updateProfile can handle all fields from CreateInstaProfileDto for an update.
    const profile = await this.profilesService.updateProfile(id, updateData);
    const {
      orianeUser: _orianeUser,
      contents: _contents,
      ...response
    } = profile; // Exclude relations
    return response as InstaProfileResponseDto;
  }

  // You might want a @Patch(':id') endpoint using UpdateInstaProfileDto for partial updates.

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an Instagram profile by ID.' })
  @ApiParam({
    name: 'id',
    description: 'UUID of the profile to delete',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({ status: 204, description: 'Profile deleted successfully.' })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  async deleteProfile(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    this.logger.log(`Attempting to delete profile with ID: ${id}`);
    await this.profilesService.deleteProfile(id);
  }
}
