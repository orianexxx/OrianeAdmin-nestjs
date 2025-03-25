import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { AxiosError } from 'axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface HikerUserProfile {
  user: {
    public_email: any;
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

  async getUserByUsername(username: string) {
    try {
      const params: Record<string, string> = { username: username };
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/by/username`,
        {
          params,
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getUserByUsername');
    }
  }

  async getUserClips(userId: string, pageId?: string) {
    try {
      const params: Record<string, string> = { user_id: userId };
      if (pageId) {
        params.page_id = pageId;
      }
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/clips`,
        {
          params,
          headers: { 'x-access-key': this.apiKey },
        },
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error, 'getUserClips');
    }
  }

  async getUserMedias(userId: string, pageId?: string) {
    try {
      const params: Record<string, string> = { user_id: userId };
      if (pageId) {
        params.page_id = pageId;
      }
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/user/medias`,
        {
          params,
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
  async getMediaById(id: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/info/by/id`, {
          params: { id: id },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaById');
    }
  }

  async getMediaInfoByUrl(url: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/info/by/url`, {
          params: { url: url },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaInfoByUrl');
    }
  }

  async getMediaInfoByCode(code: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/info/by/code`, {
          params: { code: code },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaInfoByCode');
    }
  }

  async getMediaComments(mediaId: string, pageId?: string) {
    try {
      const params: Record<string, string> = { id: mediaId };
      if (pageId) {
        params.page_id = pageId;
      }
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/v2/media/comments`,
        {
          params,
          headers: { 'x-access-key': this.apiKey },
        },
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
          params: { id: mediaId },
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

  async getStoryById(storyId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/story/by/id`, {
          params: { story_id: storyId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getStoryById');
    }
  }

  async getStoryByUrl(storyUrl: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/story/by/url`, {
          params: { story_url: storyUrl },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getStoryByUrl');
    }
  }

  async getTrackByCanonicalId(canonicalId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/track/by/canonical/id`, {
          params: { canonical_id: canonicalId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getTrackByCanonicalId');
    }
  }

  async getTrackById(trackId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/track/by/id`, {
          params: { track_id: trackId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getTrackById');
    }
  }

  async getTrackStreamById(trackId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/track/stream/by/id`, {
          params: { track_id: trackId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getTrackStreamById');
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

  async getHashtagByName(name: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/hashtag/by/name`, {
          params: { name },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getHashtagByName');
    }
  }

  async getHashtagTopMedias(hashtagId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/hashtag/medias/top`, {
          params: { hashtag_id: hashtagId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getHashtagTopMedias');
    }
  }

  async getHashtagRecentMedias(hashtagId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/hashtag/medias/recent`, {
          params: { hashtag_id: hashtagId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getHashtagRecentMedias');
    }
  }

  async getHashtagClipsMedias(hashtagId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/hashtag/medias/clips`, {
          params: { hashtag_id: hashtagId },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getHashtagClipsMedias');
    }
  }

  async getMediaInfoByCode(code: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/v2/media/info/by/code`, {
          params: { code: code },
          headers: { 'x-access-key': this.apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      await this.handleApiError(error as AxiosError, 'getMediaInfoByCode');
    }
  }

}
