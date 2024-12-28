import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { AxiosError } from 'axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface HikerUserProfile {
  user: {
    pk: string;
    username: string;
    full_name: string;
    is_private: boolean;
    profile_pic_url: string;
    profile_pic_url_hd: string;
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

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>('HIKER_API_URL');
    this.apiKey = this.configService.get<string>('HIKER_API_KEY');
  }

  private async handleApiError(
    error: AxiosError,
    operation: string,
  ): Promise<never> {
    console.error(`Error during ${operation}:`, error.message);
    throw new HttpException(
      `Hiker API Error: ${operation} failed`,
      HttpStatus.BAD_GATEWAY,
    );
  }

  async getUserByUsername(username: string): Promise<HikerUserProfile> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/user/by/username`, {
          params: { username },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getUserByUsername');
    }
  }

  async getUserMedias(userId: string, amount = 50, endCursor?: string) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/medias`,
        {
          params: { user_id: userId, amount, end_cursor: endCursor },
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserMedias');
    }
  }

  async getUserStories(username: string) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/stories/by/username`,
        {
          params: { username },
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserStories');
    }
  }

  async getUserHighlights(userId: string) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/highlights`,
        {
          params: { user_id: userId },
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserHighlights');
    }
  }

  async getUserFollowers(userId: string, amount?: number) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/followers`,
        {
          params: { user_id: userId, amount },
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserFollowers');
    }
  }

  async getUserFollowing(userId: string, amount?: number) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/following`,
        {
          params: { user_id: userId, amount },
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserFollowing');
    }
  }
  async getMediaById(mediaId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/info/by/id`, {
          params: { media_id: mediaId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaById');
    }
  }

  async getMediaComments(mediaId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/comments`, {
          params: { media_id: mediaId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaComments');
    }
  }

  async getMediaLikers(mediaId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/likers`, {
          params: { media_id: mediaId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaLikers');
    }
  }

  async getMediaTemplate(mediaId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/template`, {
          params: { media_id: mediaId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaTemplate');
    }
  }

  async searchInstagramHandles(query: string) {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v1/search/users`,
        { params: { query }, headers: { 'x-access-key': this.apiKey } },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'searchInstagramHandles');
    }
  }
}
