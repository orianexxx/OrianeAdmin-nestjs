import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';

@Injectable()
export class ContentCollectorService {
  private readonly logger = new Logger(ContentCollectorService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly hikerApiClient: HikerApiClientService,
  ) {}

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async collectReels(username: string): Promise<void> {
    try {
      this.logger.log(`Fetching reels for ${username}...`);

      const { data: profile, error: profileError } = await this.supabase
        .getClient()
        .from('insta_profiles')
        .select('user_id')
        .eq('username', username)
        .single();

      if (profileError || !profile) {
        throw new HttpException(
          `Profile not found for ${username}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const userId = profile.user_id;
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      let nextPageId: string | undefined = undefined;

      while (true) {
        const response = await this.hikerApiClient.getUserClips(
          userId,
          nextPageId,
        );

        if (!response || !response.response?.items) {
          this.logger.warn(`No media found for ${username}. Stopping.`);
          break;
        }

        const reels = response.response.items;
        let stopFetching = false;

        for (const reel of reels) {
          const reelDate = new Date(reel.media.taken_at * 1000);

          if (reelDate < sixMonthsAgo) {
            this.logger.log(
              `🛑 Stopping fetch: Found reel older than 6 months -> ${reelDate.toISOString()}`,
            );
            stopFetching = true;
            break;
          }

          await this.saveReel(reel);
        }

        if (stopFetching) break;

        nextPageId = response.next_page_id;

        if (!nextPageId) {
          this.logger.log(
            `✅ No more pages. Finished fetching for ${username}.`,
          );
          break;
        }

        this.logger.log(`➡️ Fetching next page: ${nextPageId}`);
      }

      await this.supabase
        .getClient()
        .from('oriane_users')
        .update({ first_fetched: new Date().toISOString() })
        .eq('username', username);
    } catch (error) {
      this.logger.error(
        `❌ Error collecting reels for ${username}: ${error.message}`,
      );
    }
  }

  async saveReel(reelData: any): Promise<void> {
    try {
      if (!reelData.media) {
        this.logger.warn(`⚠️ No media, invalid Reel!`);
        return;
      }

      const media = reelData.media;

      console.log(
        `🟢 Processing reel: ${media.pk} from ${media.user?.username} handle`,
      );

      const media_id = media.pk;
      const video_url = media.video_url;
      const caption = media?.caption;
      const taken_at = media.taken_at;
      const like_count = media?.like_count;
      const comment_count = media?.comment_count;
      const play_count = media?.play_count;
      const duration = media.video_duration;
      const fb_play_count = media?.fb_play_count;
      const ig_play_count = media?.ig_play_count;
      const reshare_count = media?.reshare_count;
      const user = media.user;
      const media_type = media.media_type;
      const image_versions2 = media.image_versions2;
      const location = media.location;
      const code = media.code;
      const music_metadata = media.music_metadata;
      const clips_metadata = media.clips_metadata;
      const video_type = media.video_type;
      const video_width = media.original_width;
      const video_height = media.original_height;
      const video_dash_manifest = media.video_dash_manifest;
      const mezql_token = media.mezql_token;
      const integrity_review_decision = media.integrity_review_decision;
      const is_visual_reply_commenter_notice_enabled =
        media.is_visual_reply_commenter_notice_enabled;
      const scrubber_spritesheet_info_candidates =
        media.scrubber_spritesheet_info_candidates;
      const coauthor_producers = media.coauthor_producers;
      const thumbnail_url = image_versions2?.candidates?.[0]?.url || null;
      const music_canonical_id = music_metadata?.music_canonical_id || null;
      const music_audio_type = music_metadata?.music_info?.audio_type || null;
      const music_artist =
        music_metadata?.music_info?.music_asset_info?.display_artist || null;
      const music_album =
        music_metadata?.music_info?.music_asset_info?.title || null;
      const music_is_explicit =
        music_metadata?.music_info?.music_asset_info?.is_explicit || false;
      const clips_duration_ms = clips_metadata?.clips_duration_ms || null;
      const clips_audio_asset_id = clips_metadata?.clips_audio_asset_id || null;
      const created_at = new Date(taken_at * 1000).toISOString();

      const { data: profile, error: profileError } = await this.supabase
        .getClient()
        .from('insta_profiles')
        .select('user_id')
        .eq('username', media.user?.username)
        .single();

      if (profileError || !profile) {
        console.error(`⚠️ User_id from ${user?.username} handle not found.`);
        return;
      }

      const user_id = media.user.pk;

      const { data: existingReel } = await this.supabase
        .getClient()
        .from('watched_content')
        .select('code')
        .eq('code', code)
        .single();

      if (existingReel) {
        console.log(
          `🔄 This reel already exists in watched_content, upgrading...`,
        );
        await this.supabase
          .getClient()
          .from('watched_content')
          .update({
            media_id,
            video_url,
            caption: caption?.text || '',
            created_at,
            updated_at: new Date().toISOString(),
            like_count,
            username: user?.username,
            comment_count,
            status: 'Active',
            play_count,
            duration,
            fb_play_count,
            ig_play_count,
            reshare_count,
            owner_full_name: user?.full_name,
            owner_is_verified: user?.is_verified,
            owner_is_private: user?.is_private,
            thumbnail_url,
            location_pk: location?.pk || null,
            location_name: location?.name || null,
            location_address: location?.address || null,
            location_city: location?.city || null,
            code,
            music_canonical_id,
            media_type,
            music_audio_type,
            music_artist,
            music_album,
            music_is_explicit,
            clips_duration_ms,
            clips_audio_asset_id,
            video_type,
            video_width,
            video_height,
            video_dash_manifest,
            mezql_token,
            integrity_review_decision,
            is_visual_reply_commenter_notice_enabled,
            scrubber_spritesheet_info_candidates,
            coauthor_producers,
            user_id,
          })
          .eq('code', existingReel.code);
        return;
      }

      const { data: protectedContent } = await this.supabase
        .getClient()
        .from('protected_content')
        .select('code')
        .eq('code', code)
        .single();

      if (protectedContent) {
        console.log(
          `🛡️ Media ${media_id} is already protected. Updating is_watched=true in protected_content.`,
        );

        await this.supabase
          .getClient()
          .from('protected_content')
          .update({ is_watched: true })
          .eq('code', protectedContent.code);

        return;
      }

      console.log(`🆕 Inserting new reel in watched_content: ${media_id}`);
      const { error, status } = await this.supabase
        .getClient()
        .from('watched_content')
        .insert({
          media_id,
          video_url,
          caption: caption?.text || '',
          created_at,
          updated_at: new Date().toISOString(),
          like_count,
          username: user?.username || '',
          comment_count,
          status: 'Active',
          play_count,
          duration,
          fb_play_count,
          ig_play_count,
          reshare_count,
          owner_full_name: user?.full_name,
          owner_is_verified: user.is_verified,
          owner_is_private: user.is_private,
          thumbnail_url,
          location_pk: location?.pk || null,
          location_name: location?.name || null,
          location_address: location?.address || null,
          location_city: location?.city || null,
          code,
          music_canonical_id,
          media_type,
          music_audio_type,
          music_artist,
          music_album,
          music_is_explicit,
          clips_duration_ms,
          clips_audio_asset_id,
          video_type,
          video_width,
          video_height,
          video_dash_manifest,
          mezql_token,
          integrity_review_decision,
          is_visual_reply_commenter_notice_enabled,
          scrubber_spritesheet_info_candidates,
          coauthor_producers,
          user_id,
        });

      if (error) {
        this.logger.error(`❌ Error inserting new reel ${media_id}:`, error);
      } else if (status === 201) {
        this.logger.log(
          `✅ Reel ${media_id} correctly stored in watched_content.`,
        );
      }
    } catch (error) {
      console.error(
        `❌ Error storing reel ${reelData.media?.pk}: ${error.message}`,
      );
    }
  }

  shouldContinueFetching(reels: any[]): boolean {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    return reels.some((reel) => new Date(reel.created_at) > sixMonthsAgo);
  }
}
