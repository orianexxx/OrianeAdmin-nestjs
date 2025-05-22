// src/hiker-api-client/hiker.controller.ts (Adjust path as necessary)
import { Controller, Get, Query, Logger, ValidationPipe } from '@nestjs/common'; // Added Logger, ValidationPipe
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { HikerApiClientService } from './hikerApiClient.service'; // Import HikerUserProfileResponse
import {
  GetUserMediaParamsDto,
  GetUserFollowsParamsDto,
  GetMediaCommentsParamsDto,
} from './dto/hiker-api-query.dto'; // Import DTOs

@ApiTags('Hiker API Client (Instagram Scrapper)') // More descriptive tag
@Controller('hiker-api') // Simplified base path, or keep original 'tasks/hiker-api-client'
export class HikerController {
  private readonly logger = new Logger(HikerController.name); // Logger for the controller

  constructor(private readonly hikerApiService: HikerApiClientService) {}

  @Get('user/by-username')
  @ApiOperation({ summary: 'Get user profile by username' })
  @ApiQuery({
    name: 'username',
    type: String,
    required: true,
    description: 'The Instagram username',
  })
  @ApiResponse({
    status: 200,
    description:
      'User details retrieved successfully.' /* type: HikerUserProfileResponse - Add if you want to explicitly type response schema */,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request (e.g., missing username).',
  })
  @ApiResponse({ status: 404, description: 'User not found by Hiker API.' })
  @ApiResponse({ status: 502, description: 'Bad Gateway (Hiker API error).' })
  async getUserByUsername(@Query('username') username: string): Promise<any> {
    this.logger.log(`Request to get user by username: ${username}`);
    return this.hikerApiService.getUserByUsername(username);
  }

  @Get('user/clips')
  @ApiOperation({ summary: "Get user's clips (videos) by user_id" })
  // ApiQuery decorators are handled by DTO if ValidationPipe is used on @Query()
  @ApiResponse({
    status: 200,
    description: "User's clips retrieved successfully.",
  })
  async getUserClips(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    params: GetUserMediaParamsDto,
  ): Promise<any> {
    this.logger.log(
      `Request to get user clips for user_id: ${params.user_id}, page_id: ${params.page_id}`,
    );
    return this.hikerApiService.getUserClips(params.user_id, params.page_id);
  }

  @Get('user/medias')
  @ApiOperation({ summary: "Get user's medias by user_id" })
  @ApiResponse({
    status: 200,
    description: "User's medias retrieved successfully.",
  })
  async getUserMedias(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    params: GetUserMediaParamsDto,
  ): Promise<any> {
    this.logger.log(
      `Request to get user medias for user_id: ${params.user_id}, page_id: ${params.page_id}`,
    );
    return this.hikerApiService.getUserMedias(params.user_id, params.page_id);
  }

  @Get('user/stories/by-username') // Added full path for clarity from service
  @ApiOperation({ summary: "Get user's stories by username" })
  @ApiQuery({ name: 'username', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: "User's stories retrieved successfully.",
  })
  async getUserStories(@Query('username') username: string): Promise<any> {
    this.logger.log(`Request to get user stories for username: ${username}`);
    return this.hikerApiService.getUserStories(username);
  }

  @Get('user/highlights')
  @ApiOperation({ summary: "Get user's highlights by user_id" })
  @ApiQuery({ name: 'user_id', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: "User's highlights retrieved successfully.",
  })
  async getUserHighlights(@Query('user_id') userId: string): Promise<any> {
    this.logger.log(`Request to get user highlights for user_id: ${userId}`);
    return this.hikerApiService.getUserHighlights(userId);
  }

  @Get('user/followers')
  @ApiOperation({ summary: "Get user's followers by user_id" })
  @ApiResponse({
    status: 200,
    description: "User's followers retrieved successfully.",
  })
  async getUserFollowers(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    params: GetUserFollowsParamsDto,
  ): Promise<any> {
    this.logger.log(
      `Request to get user followers for user_id: ${params.user_id}, amount: ${params.amount}`,
    );
    return this.hikerApiService.getUserFollowers(params.user_id, params.amount);
  }

  @Get('user/following')
  @ApiOperation({ summary: "Get user's following list by user_id" })
  @ApiResponse({
    status: 200,
    description: "User's following list retrieved successfully.",
  })
  async getUserFollowing(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    params: GetUserFollowsParamsDto,
  ): Promise<any> {
    this.logger.log(
      `Request to get user following for user_id: ${params.user_id}, amount: ${params.amount}`,
    );
    return this.hikerApiService.getUserFollowing(params.user_id, params.amount);
  }

  @Get('media/info/by-id')
  @ApiOperation({ summary: 'Get media information by media ID' })
  @ApiQuery({
    name: 'id',
    type: String,
    required: true,
    description: "The media's unique ID",
  })
  @ApiResponse({
    status: 200,
    description: 'Media information retrieved successfully.',
  })
  async getMediaById(@Query('id') id: string): Promise<any> {
    this.logger.log(`Request to get media info by ID: ${id}`);
    return this.hikerApiService.getMediaById(id);
  }

  @Get('media/info/by-url')
  @ApiOperation({ summary: 'Get media information by media URL' })
  @ApiQuery({
    name: 'url',
    type: String,
    required: true,
    description: 'The URL of the media',
  })
  @ApiResponse({
    status: 200,
    description: 'Media information retrieved successfully.',
  })
  async getMediaInfoByUrl(@Query('url') url: string): Promise<any> {
    this.logger.log(`Request to get media info by URL: ${url}`);
    return this.hikerApiService.getMediaInfoByUrl(url);
  }

  @Get('media/info/by-code')
  @ApiOperation({ summary: 'Get media information by media shortcode' })
  @ApiQuery({
    name: 'code',
    type: String,
    required: true,
    description: 'The shortcode of the media',
  })
  @ApiResponse({
    status: 200,
    description: 'Media information retrieved successfully.',
  })
  async getMediaInfoByCode(@Query('code') code: string): Promise<any> {
    this.logger.log(`Request to get media info by code: ${code}`);
    return this.hikerApiService.getMediaInfoByCode(code);
  }

  @Get('media/comments')
  @ApiOperation({ summary: "Get media's comments by media ID" })
  // ApiQuery decorators are handled by DTO
  @ApiResponse({
    status: 200,
    description: "Media's comments retrieved successfully.",
  })
  async getMediaComments(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    params: GetMediaCommentsParamsDto,
  ): Promise<any> {
    this.logger.log(
      `Request to get media comments for mediaId: ${params.id}, page_id: ${params.page_id}`,
    );
    return this.hikerApiService.getMediaComments(params.id, params.page_id);
  }

  @Get('media/likers')
  @ApiOperation({ summary: 'Get list of likers for a media item' })
  @ApiQuery({
    name: 'id',
    type: String,
    required: true,
    description: "The media's unique ID",
  })
  @ApiResponse({
    status: 200,
    description: 'Media likers retrieved successfully.',
  })
  async getMediaLikers(@Query('id') mediaId: string): Promise<any> {
    this.logger.log(`Request to get media likers for mediaId: ${mediaId}`);
    return this.hikerApiService.getMediaLikers(mediaId);
  }

  @Get('media/template')
  @ApiOperation({ summary: 'Get media template by media ID' })
  @ApiQuery({
    name: 'mediaId',
    type: String,
    required: true,
    description:
      "The media's unique ID from Hiker API (often different from Instagram's media ID)",
  })
  @ApiResponse({
    status: 200,
    description: 'Media template retrieved successfully.',
  })
  async getMediaTemplate(@Query('mediaId') mediaId: string): Promise<any> {
    this.logger.log(`Request to get media template for mediaId: ${mediaId}`);
    return this.hikerApiService.getMediaTemplate(mediaId);
  }

  @Get('story/by-id')
  @ApiOperation({ summary: 'Get story by story ID' })
  @ApiQuery({
    name: 'storyId',
    type: String,
    required: true,
    description: "The story's unique ID",
  })
  @ApiResponse({ status: 200, description: 'Story retrieved successfully.' })
  async getStoryById(@Query('storyId') storyId: string): Promise<any> {
    this.logger.log(`Request to get story by ID: ${storyId}`);
    return this.hikerApiService.getStoryById(storyId);
  }

  @Get('story/by-url')
  @ApiOperation({ summary: 'Get story by story URL' })
  @ApiQuery({
    name: 'storyUrl',
    type: String,
    required: true,
    description: 'The URL of the story',
  })
  @ApiResponse({ status: 200, description: 'Story retrieved successfully.' })
  async getStoryByUrl(@Query('storyUrl') storyUrl: string): Promise<any> {
    this.logger.log(`Request to get story by URL: ${storyUrl}`);
    return this.hikerApiService.getStoryByUrl(storyUrl);
  }

  @Get('track/by-id')
  @ApiOperation({ summary: 'Get track information by track ID' })
  @ApiQuery({ name: 'trackId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track information retrieved successfully.',
  })
  async getTrackById(@Query('trackId') trackId: string): Promise<any> {
    this.logger.log(`Request to get track by ID: ${trackId}`);
    return this.hikerApiService.getTrackById(trackId);
  }

  @Get('track/by-canonical-id')
  @ApiOperation({ summary: 'Get track information by canonical ID' })
  @ApiQuery({ name: 'canonicalId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track information retrieved successfully.',
  })
  async getTrackByCanonicalId(
    @Query('canonicalId') canonicalId: string,
  ): Promise<any> {
    this.logger.log(`Request to get track by canonical ID: ${canonicalId}`);
    return this.hikerApiService.getTrackByCanonicalId(canonicalId);
  }

  @Get('track/stream/by-id')
  @ApiOperation({ summary: 'Get track stream by track ID' })
  @ApiQuery({ name: 'trackId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track stream retrieved successfully.',
  })
  async getTrackStreamById(@Query('trackId') trackId: string): Promise<any> {
    this.logger.log(`Request to get track stream by ID: ${trackId}`);
    return this.hikerApiService.getTrackStreamById(trackId);
  }

  @Get('search/users') // Added full path for clarity from service
  @ApiOperation({ summary: 'Search for Instagram users/handles' })
  @ApiQuery({
    name: 'query',
    type: String,
    required: true,
    description: 'Search query for usernames',
  })
  @ApiResponse({
    status: 200,
    description: 'Search results retrieved successfully.',
  })
  async searchInstagramHandles(@Query('query') query: string): Promise<any> {
    this.logger.log(`Request to search Instagram handles with query: ${query}`);
    return this.hikerApiService.searchInstagramHandles(query);
  }

  @Get('hashtag/by-name')
  @ApiOperation({ summary: 'Get hashtag information by name' })
  @ApiQuery({
    name: 'name',
    type: String,
    required: true,
    description: "The name of the hashtag (without '#')",
  })
  @ApiResponse({
    status: 200,
    description: 'Hashtag information retrieved successfully.',
  })
  async getHashtagByName(@Query('name') name: string): Promise<any> {
    this.logger.log(`Request to get hashtag by name: ${name}`);
    return this.hikerApiService.getHashtagByName(name);
  }

  @Get('hashtag/medias/top')
  @ApiOperation({ summary: "Get a hashtag's top medias by hashtag ID" })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: "Hashtag's top medias retrieved successfully.",
  })
  async getHashtagTopMedias(
    @Query('hashtagId') hashtagId: string,
  ): Promise<any> {
    this.logger.log(`Request to get hashtag top medias for ID: ${hashtagId}`);
    return this.hikerApiService.getHashtagTopMedias(hashtagId);
  }

  @Get('hashtag/medias/recent')
  @ApiOperation({ summary: "Get a hashtag's recent medias by hashtag ID" })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: "Hashtag's recent medias retrieved successfully.",
  })
  async getHashtagRecentMedias(
    @Query('hashtagId') hashtagId: string,
  ): Promise<any> {
    this.logger.log(
      `Request to get hashtag recent medias for ID: ${hashtagId}`,
    );
    return this.hikerApiService.getHashtagRecentMedias(hashtagId);
  }

  @Get('hashtag/medias/clips')
  @ApiOperation({ summary: "Get a hashtag's clips by hashtag ID" })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: "Hashtag's clips retrieved successfully.",
  })
  async getHashtagClipsMedias(
    @Query('hashtagId') hashtagId: string,
  ): Promise<any> {
    this.logger.log(`Request to get hashtag clips for ID: ${hashtagId}`);
    return this.hikerApiService.getHashtagClipsMedias(hashtagId);
  }
}
