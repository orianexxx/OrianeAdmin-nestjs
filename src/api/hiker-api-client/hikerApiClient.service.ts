// src/hiker-api-client/hiker-api-client.service.ts (Adjust path as necessary)
import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { AxiosError, AxiosRequestConfig } from 'axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

// Existing interface, keep as is
export interface HikerUserProfile {
  user: {
    public_email: any;
    pk: string;
    username: string;
    full_name: string;
    is_private: boolean;
    profile_pic_url: string;
    profile_pic_url_hd: string; // Assuming this was intended to be in the original interface
    is_verified: boolean;
    media_count: number;
    follower_count: number;
    following_count: number;
    biography: string;
    external_url: string;
    account_type: string;
    is_business: boolean;
    category: string;
    average_like_count: number;
    average_comment_count: number;
  };
}

@Injectable()
export class HikerApiClientService {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly logger = new Logger(HikerApiClientService.name); // Added logger

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>('HIKER_API_URL');
    this.apiKey = this.configService.get<string>('HIKER_API_KEY');

    if (!this.baseUrl || !this.apiKey) {
      this.logger.error('HIKER_API_URL or HIKER_API_KEY is not configured!');
      // Consider throwing an error if these are critical for service operation
    }
  }

  // Centralized error handler - kept as is from your original, but ensures it's used
  private async handleApiError(
    error: AxiosError,
    operation: string,
  ): Promise<never> {
    // 'never' indicates this function will always throw an error
    this.logger.error(
      `Error during Hiker API operation "${operation}": ${error.message}`,
      error.response?.data || error.stack,
    );

    let statusCode = HttpStatus.BAD_GATEWAY; // Default for upstream errors
    let message = `Hiker API Error: Operation "${operation}" failed.`;

    if (error.response) {
      message += ` Status: ${error.response.status}. Response: ${JSON.stringify(error.response.data)}`;
      // Optionally map specific upstream errors to different NestJS HttpExceptions
      if (error.response.status === HttpStatus.NOT_FOUND) {
        statusCode = HttpStatus.NOT_FOUND;
      } else if (
        error.response.status === HttpStatus.UNAUTHORIZED ||
        error.response.status === HttpStatus.FORBIDDEN
      ) {
        statusCode = HttpStatus.UNAUTHORIZED; // Or FORBIDDEN
      }
      // Add other status code mappings as needed
    }

    throw new HttpException(message, statusCode);
  }

  // Helper to build common request config
  private getRequestConfig(params?: Record<string, any>): AxiosRequestConfig {
    return {
      params,
      headers: { 'x-access-key': this.apiKey },
    };
  }

  async getUserByUsername(username: string): Promise<HikerUserProfile> {
    // Using your defined interface
    try {
      const response = await firstValueFrom(
        this.httpService.get<HikerUserProfile>( // Specify expected response type
          `${this.baseUrl}/v2/user/by/username`,
          this.getRequestConfig({ username }),
        ),
      );
      return response.data;
    } catch (error) {
      // The 'as AxiosError' cast is important if the caught error might not be an AxiosError
      // but in HttpService context, it usually is for network/HTTP issues.
      return this.handleApiError(error as AxiosError, 'getUserByUsername');
    }
  }

  async getUserClips(userId: string, pageId?: string): Promise<any> {
    const params: Record<string, string> = { user_id: userId };
    if (pageId) {
      params.page_id = pageId;
    }
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/clips`,
          this.getRequestConfig(params),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserClips');
    }
  }

  async getUserMedias(userId: string, pageId?: string): Promise<any> {
    const params: Record<string, string> = { user_id: userId };
    if (pageId) {
      params.page_id = pageId;
    }
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/medias`,
          this.getRequestConfig(params),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserMedias');
    }
  }

  async getUserStories(username: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/stories/by/username`,
          this.getRequestConfig({ username }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserStories');
    }
  }

  async getUserHighlights(userId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/highlights`,
          this.getRequestConfig({ user_id: userId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserHighlights');
    }
  }

  async getUserFollowers(userId: string, amount?: number): Promise<any> {
    const params: Record<string, any> = { user_id: userId };
    if (amount !== undefined) params.amount = amount;
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/followers`,
          this.getRequestConfig(params),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserFollowers');
    }
  }

  async getUserFollowing(userId: string, amount?: number): Promise<any> {
    const params: Record<string, any> = { user_id: userId };
    if (amount !== undefined) params.amount = amount;
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/user/following`,
          this.getRequestConfig(params),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getUserFollowing');
    }
  }

  async getMediaById(id: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/info/by/id`,
          this.getRequestConfig({ id }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaById');
    }
  }

  async getMediaInfoByUrl(url: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/info/by/url`,
          this.getRequestConfig({ url }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaInfoByUrl');
    }
  }

  async getMediaComments(mediaId: string, pageId?: string): Promise<any> {
    const params: Record<string, string> = { id: mediaId };
    if (pageId) {
      params.page_id = pageId;
    }
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/comments`,
          this.getRequestConfig(params),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaComments');
    }
  }

  async getMediaLikers(mediaId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/likers`,
          this.getRequestConfig({ id: mediaId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaLikers');
    }
  }

  async getMediaTemplate(mediaId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/template`,
          this.getRequestConfig({ media_id: mediaId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaTemplate');
    }
  }

  async getStoryById(storyId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/story/by/id`,
          this.getRequestConfig({ story_id: storyId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getStoryById');
    }
  }

  async getStoryByUrl(storyUrl: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/story/by/url`,
          this.getRequestConfig({ story_url: storyUrl }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getStoryByUrl');
    }
  }

  async getTrackByCanonicalId(canonicalId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/track/by/canonical/id`,
          this.getRequestConfig({ canonical_id: canonicalId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getTrackByCanonicalId');
    }
  }

  async getTrackById(trackId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/track/by/id`,
          this.getRequestConfig({ track_id: trackId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getTrackById');
    }
  }

  async getTrackStreamById(trackId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/track/stream/by/id`,
          this.getRequestConfig({ track_id: trackId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getTrackStreamById');
    }
  }

  async searchInstagramHandles(query: string): Promise<any> {
    try {
      // Original used this.httpService.axiosRef.get, switching to firstValueFrom for consistency
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v1/search/users`, // Note: v1 endpoint
          this.getRequestConfig({ query }),
        ),
      );
      return response.data;
    } catch (error) {
      // The original handleApiError didn't take AxiosError explicitly for this one, but it should be an AxiosError
      return this.handleApiError(error as AxiosError, 'searchInstagramHandles');
    }
  }

  async getHashtagByName(name: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/hashtag/by/name`,
          this.getRequestConfig({ name }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getHashtagByName');
    }
  }

  async getHashtagTopMedias(hashtagId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/hashtag/medias/top`,
          this.getRequestConfig({ hashtag_id: hashtagId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getHashtagTopMedias');
    }
  }

  async getHashtagRecentMedias(hashtagId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/hashtag/medias/recent`,
          this.getRequestConfig({ hashtag_id: hashtagId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getHashtagRecentMedias');
    }
  }

  async getHashtagClipsMedias(hashtagId: string): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/hashtag/medias/clips`,
          this.getRequestConfig({ hashtag_id: hashtagId }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getHashtagClipsMedias');
    }
  }

  async getMediaInfoByCode(code: string): Promise<any> {
    // Matched original method name
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/v2/media/info/by/code`,
          this.getRequestConfig({ code }),
        ),
      );
      return response.data;
    } catch (error) {
      return this.handleApiError(error as AxiosError, 'getMediaInfoByCode');
    }
  }
}
