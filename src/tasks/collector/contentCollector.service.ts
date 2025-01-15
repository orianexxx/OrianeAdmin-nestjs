import { Injectable, Logger } from '@nestjs/common';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';
import { SupabaseService } from '../../database/supabase.service';
import { retry } from '../../utils';

@Injectable()
export class ContentCollectorService {
  private readonly logger = new Logger(ContentCollectorService.name);

  constructor(
    private readonly hikerApiClient: HikerApiClientService,
    private readonly supabase: SupabaseService,
  ) {}

  async collectUserContent(username: string): Promise<void> {
    this.logger.log(`Starting content collection for ${username}`);

    try {
      const { user: userProfile } = await retry(() =>
        this.hikerApiClient.getUserByUsername(username),
      );

      const userId = userProfile.pk;

      const mediaResponse = await retry(() =>
        this.hikerApiClient.getUserMedias(userId),
      );

      const mediaItems = mediaResponse.items;

      for (const media of mediaItems) {
        await this.saveMedia(media, userId);

        await this.collectMediaComments(media.id, userId);
      }

      this.logger.log(`Content collection completed for ${username}`);
    } catch (error) {
      this.logger.error(
        `Error collecting content for ${username}: ${error.message}`,
      );
      throw error;
    }
  }

  private async saveMedia(media: any, userId: string): Promise<void> {
    const { error } = await this.supabase
      .getClient()
      .from('protected_content')
      .upsert(
        {
          media_id: media.id,
          user_id: userId,
          thumbnail_url: media.image_versions2.candidates[0].url,
          caption: media.caption?.text || '',
          like_count: media.like_count,
          comment_count: media.comment_count,
          created_at: new Date(media.taken_at * 1000).toISOString(),
        },
        { onConflict: 'media_id' },
      );

    if (error) {
      this.logger.error(`Failed to save media ${media.id}:`, error.message);
      throw error;
    }
  }

  private async collectMediaComments(
    mediaId: string,
    orianeUserId: string,
  ): Promise<void> {
    try {
      const commentsResponse =
        await this.hikerApiClient.getMediaComments(mediaId);
      const comments = commentsResponse.items;

      for (const comment of comments) {
        await this.saveComment(comment, mediaId, orianeUserId);
      }
    } catch (error) {
      this.logger.error(
        `Failed to fetch comments for media ${mediaId}:`,
        error.message,
      );
    }
  }

  private async saveComment(
    comment: any,
    mediaId: string,
    orianeUserId: string,
  ): Promise<void> {
    const { error } = await this.supabase
      .getClient()
      .from('comments')
      .insert({
        comment_id: comment.pk,
        media_id: mediaId,
        user_id: orianeUserId,
        username: comment.user.username,
        text: comment.text,
        created_at: new Date(comment.created_at * 1000).toISOString(),
      });

    if (error) {
      this.logger.error(`Failed to save comment ${comment.pk}:`, error.message);
    }
  }
}
