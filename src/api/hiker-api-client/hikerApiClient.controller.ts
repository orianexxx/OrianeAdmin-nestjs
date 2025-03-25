import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { HikerApiClientService } from './hikerApiClient.service';

@ApiTags('Hiker API Client')
@Controller('tasks/hiker-api-client')
export class HikerController {
  constructor(private readonly hikerApiService: HikerApiClientService) {}

  @Get('user/by-username')
  @ApiOperation({ summary: 'Get user by username' })
  @ApiQuery({ name: 'username', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'User details retrieved successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  async getUserByUsername(@Query('username') username: string) {
    return this.hikerApiService.getUserByUsername(username);
  }

  @Get('user/clips')
  @ApiOperation({ summary: 'Get user medias by user_id' })
  @ApiQuery({ name: 'user_id', type: String, required: true })
  @ApiQuery({ name: 'page_id', type: String, required: false })
  @ApiResponse({
    status: 200,
    description: 'User medias retrieved successfully',
  })
  async getUserClips(
    @Query('user_id') userId: string,
    @Query('page_id') pageId?: string,
  ) {
    return this.hikerApiService.getUserClips(userId, pageId);
  }

  @Get('user/medias')
  @ApiOperation({ summary: 'Get user medias by user_id' })
  @ApiQuery({ name: 'user_id', type: String, required: true })
  @ApiQuery({ name: 'page_id', type: String, required: false })
  @ApiResponse({
    status: 200,
    description: 'User medias retrieved successfully',
  })
  async getUserMedias(
    @Query('user_id') userId: string,
    @Query('page_id') pageId?: string,
  ) {
    return this.hikerApiService.getUserMedias(userId, pageId);
  }

  @Get('media/info/by-id')
  @ApiOperation({ summary: 'Get media info by ID' })
  @ApiQuery({ name: 'mediaId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Media info retrieved successfully',
  })
  async getMediaById(@Query('id') id: string) {
    return this.hikerApiService.getMediaById(id);
  }

  @Get('media/info/by-url')
  async getMediaInfoByUrl(@Query('url') url: string) {
    return this.hikerApiService.getMediaInfoByUrl(url);
  }

  @Get('media/info/by-code')
  async getMediaInfoByCode(@Query('code') code: string) {
    return this.hikerApiService.getMediaInfoByCode(code);
  }

  @Get('media/comments')
  @ApiOperation({ summary: 'Get media comments' })
  @ApiQuery({ name: 'mediaId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Media comments retrieved successfully',
  })
  async getMediaComments(
    @Query('id') mediaId: string,
    @Query('page_id') pageId?: string,
  ) {
    return this.hikerApiService.getMediaComments(mediaId, pageId);
  }

  @Get('media/likers')
  @ApiOperation({ summary: 'Get media likers' })
  @ApiQuery({ name: 'mediaId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Media likers retrieved successfully',
  })
  async getMediaLikers(@Query('id') mediaId: string) {
    return this.hikerApiService.getMediaLikers(mediaId);
  }

  @Get('media/template')
  @ApiOperation({ summary: 'Get media template' })
  @ApiQuery({ name: 'mediaId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Media template retrieved successfully',
  })
  async getMediaTemplate(@Query('mediaId') mediaId: string) {
    return this.hikerApiService.getMediaTemplate(mediaId);
  }

  @Get('story/by-id')
  @ApiOperation({ summary: 'Get story by ID' })
  @ApiQuery({ name: 'storyId', type: String, required: true })
  @ApiResponse({ status: 200, description: 'Story retrieved successfully' })
  async getStoryById(@Query('storyId') storyId: string) {
    return this.hikerApiService.getStoryById(storyId);
  }

  @Get('story/by-url')
  @ApiOperation({ summary: 'Get story by URL' })
  @ApiQuery({ name: 'storyUrl', type: String, required: true })
  @ApiResponse({ status: 200, description: 'Story retrieved successfully' })
  async getStoryByUrl(@Query('storyUrl') storyUrl: string) {
    return this.hikerApiService.getStoryByUrl(storyUrl);
  }

  @Get('track/by-id')
  @ApiOperation({ summary: 'Get track by ID' })
  @ApiQuery({ name: 'trackId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track info retrieved successfully',
  })
  async getTrackById(@Query('trackId') trackId: string) {
    return this.hikerApiService.getTrackById(trackId);
  }

  @Get('track/by-canonical-id')
  @ApiOperation({ summary: 'Get track by canonical ID' })
  @ApiQuery({ name: 'canonicalId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track info retrieved successfully',
  })
  async getTrackByCanonicalId(@Query('canonicalId') canonicalId: string) {
    return this.hikerApiService.getTrackByCanonicalId(canonicalId);
  }

  @Get('track/stream/by-id')
  @ApiOperation({ summary: 'Get track stream by ID' })
  @ApiQuery({ name: 'trackId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Track stream retrieved successfully',
  })
  async getTrackStreamById(@Query('trackId') trackId: string) {
    return this.hikerApiService.getTrackStreamById(trackId);
  }

  @Get('hashtag/by-name')
  @ApiOperation({ summary: 'Get hashtag by name' })
  @ApiQuery({ name: 'name', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Hashtag info retrieved successfully',
  })
  async getHashtagByName(@Query('name') name: string) {
    return this.hikerApiService.getHashtagByName(name);
  }

  @Get('hashtag/medias/top')
  @ApiOperation({ summary: 'Get top medias for a hashtag' })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Top medias retrieved successfully',
  })
  async getHashtagTopMedias(@Query('hashtagId') hashtagId: string) {
    return this.hikerApiService.getHashtagTopMedias(hashtagId);
  }

  @Get('hashtag/medias/recent')
  @ApiOperation({ summary: 'Get recent medias for a hashtag' })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({
    status: 200,
    description: 'Recent medias retrieved successfully',
  })
  async getHashtagRecentMedias(@Query('hashtagId') hashtagId: string) {
    return this.hikerApiService.getHashtagRecentMedias(hashtagId);
  }

  @Get('hashtag/medias/clips')
  @ApiOperation({ summary: 'Get clips for a hashtag' })
  @ApiQuery({ name: 'hashtagId', type: String, required: true })
  @ApiResponse({ status: 200, description: 'Clips retrieved successfully' })
  async getHashtagClipsMedias(@Query('hashtagId') hashtagId: string) {
    return this.hikerApiService.getHashtagClipsMedias(hashtagId);
  }

  @Get('media/info/by-code')
  async getMediaInfoByCode(@Query('code') code: string) {
    return this.hikerApiService.getMediaInfoByCode(code);
  }
}
