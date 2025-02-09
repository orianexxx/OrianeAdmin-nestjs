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
  async collectReels(username: string, lastCursor?: string): Promise<void> {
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

      const response = await this.hikerApiClient.getUserClips(userId);

      if (!response || !response.response?.items) {
        throw new HttpException(
          `No media found for ${username}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const reels = response.response?.items || [];
      const nextPageId = response.response?.next_page_id;

      for (const reel of reels) {
        await this.saveReel(reel);
      }

      await this.supabase
        .getClient()
        .from('oriane_users')
        .update({ last_cursor: nextPageId || null })
        .eq('username', username);

      if (nextPageId && this.shouldContinueFetching(reels)) {
        await this.collectReels(username, nextPageId);
      }
    } catch (error) {
      this.logger.error(
        `Error collecting reels for ${username}: ${error.message}`,
      );
    }
  }

  async saveReel(reelData: any): Promise<void> {
    try {
      if (!reelData.media) {
        this.logger.warn(`⚠️ Reel inválido, no tiene media.`);
        return;
      }

      const media = reelData.media;

      console.log(
        `🟢 Procesando reel: ${media.pk} del usuario ${media.user?.username}`,
      );

      const {
        pk: media_id, // El ID real de Instagram
        video_url,
        caption,
        taken_at, // Timestamp UNIX
        like_count,
        comment_count,
        play_count,
        fb_play_count,
        ig_play_count,
        video_duration: duration,
        user: {
          pk: owner_pk,
          id: owner_id,
          username: owner_username,
          full_name: owner_full_name,
          is_verified: owner_is_verified,
          is_private: owner_is_private,
        },
        image_versions2,
        location,
        code,
        music_metadata,
        clips_metadata,
        video_type,
        original_width: video_width,
        original_height: video_height,
        video_dash_manifest,
        share_count,
        mezql_token,
        integrity_review_decision,
        is_visual_reply_commenter_notice_enabled,
        scrubber_spritesheet_info_candidates,
        coauthor_producers,
      } = media;

      // 🖼 Thumbnail
      const thumbnail_url = image_versions2?.candidates?.[0]?.url || null;

      // 📍 Ubicación
      const location_pk = location?.pk || null;
      const location_name = location?.name || null;
      const location_address = location?.address || null;
      const location_city = location?.city || null;

      // 🎵 Música
      const music_canonical_id = music_metadata?.music_canonical_id || null;
      const music_audio_type = music_metadata?.music_info?.audio_type || null;
      const music_artist =
        music_metadata?.music_info?.music_asset_info?.display_artist || null;
      const music_album =
        music_metadata?.music_info?.music_asset_info?.title || null;
      const music_is_explicit =
        music_metadata?.music_info?.music_asset_info?.is_explicit || false;

      // 🎬 Clips Metadata
      const clips_duration_ms = clips_metadata?.clips_duration_ms || null;
      const clips_audio_asset_id = clips_metadata?.clips_audio_asset_id || null;

      // 📅 Convertir UNIX timestamp a fecha legible
      const created_at = new Date(taken_at * 1000).toISOString();

      // 🔍 Obtener `user_id` desde `insta_profiles`
      const { data: profile, error: profileError } = await this.supabase
        .getClient()
        .from('insta_profiles')
        .select('user_id')
        .eq('username', owner_username)
        .single();

      if (profileError || !profile) {
        console.error(
          `⚠️ No se encontró el user_id en insta_profiles para ${owner_username}`,
        );
        return;
      }

      const user_id = profile.user_id; // ✅ Ahora `user_id` es el pk real del usuario en IG

      // 🔍 Verificar si el reel ya existe en la base de datos
      const { data: existingReel } = await this.supabase
        .getClient()
        .from('watched_content')
        .select('id')
        .eq('media_id', media_id)
        .single();

      if (existingReel) {
        console.log(`🔄 Reel ya existe en la BD, actualizando...`);
        await this.supabase
          .getClient()
          .from('watched_content')
          .update({ last_updated: new Date().toISOString() })
          .eq('id', existingReel.id);
      } else {
        console.log(`🆕 Insertando nuevo reel en la DB: ${media_id}`);
        const error = await this.supabase
          .getClient()
          .from('watched_content')
          .insert({
            media_id, // Usamos el pk real de Instagram como media_id
            video_url,
            caption: caption?.text || '',
            created_at,
            like_count,
            comment_count,
            views_count: play_count,
            duration,
            fb_play_count,
            ig_play_count,
            share_count,
            owner_pk,
            owner_id,
            owner_username,
            owner_full_name,
            owner_is_verified,
            owner_is_private,
            thumbnail_url,
            location_pk,
            location_name,
            location_address,
            location_city,
            code,
            music_canonical_id,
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
            user_id, // ✅ Ahora se guarda el user_id real del usuario en IG
            last_updated: new Date().toISOString(),
          });

        if (error) {
          this.logger.error(`❌ Error al insertar reel ${media_id}:`, error);
        } else {
          this.logger.log(`✅ Reel ${media_id} insertado correctamente.`);
        }
      }
    } catch (error) {
      console.error(
        `❌ Error guardando reel ${reelData.media?.pk}: ${error.message}`,
      );
    }
  }

  shouldContinueFetching(reels: any[]): boolean {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    return reels.some((reel) => new Date(reel.created_at) > sixMonthsAgo);
  }
}
