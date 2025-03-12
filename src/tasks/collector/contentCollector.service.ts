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
      const CONCURRENT_LIMIT = 5;

      while (true) {
        let response;
        let retries = 0;
        let delay = 200; // Tiempo base para backoff exponencial

        while (retries < 5) {
          try {
            response = await this.hikerApiClient.getUserClips(
              userId,
              nextPageId,
            );
            if (response && response.response?.items) break; // Salir si la respuesta es válida
            this.logger.warn(`⚠️ Empty response for ${username}, retrying...`);
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
          } catch (error) {
            this.logger.error(
              `❌ API Error for ${username}, retrying in ${delay}ms...`,
            );
          }

          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2; // Incrementa el tiempo de espera exponencialmente
          retries++;
        }

        if (!response || !response.response?.items) {
          this.logger.warn(`No media found for ${username}. Stopping.`);
          break;
        }

        const reels = response.response.items;

        // Detiene si encuentra un reel con más de 6 meses de antigüedad
        const outdatedReel = reels.find(
          (reel) => new Date(reel.media.taken_at * 1000) < sixMonthsAgo,
        );
        if (outdatedReel) {
          this.logger.log(
            `🛑 Stopping fetch: Found reel older than 6 months -> ${new Date(outdatedReel.media.taken_at * 1000).toISOString()}`,
          );
          break;
        }

        // Procesar reels en paralelo con un límite de concurrencia
        for (let i = 0; i < reels.length; i += CONCURRENT_LIMIT) {
          const batch = reels.slice(i, i + CONCURRENT_LIMIT);

          await Promise.all(
            batch.map(async (reel) => {
              try {
                await this.saveReel(reel);
              } catch (error) {
                this.logger.error(
                  `❌ Error saving reel ${reel.media.pk}: ${error.message}`,
                );
              }
            }),
          );
        }

        nextPageId = response.next_page_id;

        if (!nextPageId) {
          this.logger.log(
            `✅ No more pages. Finished fetching for ${username}.`,
          );
          break;
        }

        this.logger.log(`➡️ Fetching next page: ${nextPageId}`);
      }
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
      const media_id = media.pk;
      const video_url = media.video_url;
      const caption = media?.caption?.text || '';
      const created_at = new Date(media.taken_at * 1000).toISOString();
      const like_count = media?.like_count;
      const comment_count = media?.comment_count;
      const play_count = media?.play_count;
      const duration = media.video_duration;
      const username = media.user?.username || '';
      const code = media.code;
      const thumbnail_url = media.image_versions2?.candidates?.[0]?.url || null;
      const user_id = media.user.pk;

      const [profileRes, existingReelRes, protectedContentRes] =
        await Promise.all([
          this.supabase
            .getClient()
            .from('insta_profiles')
            .select('user_id')
            .eq('username', username)
            .single(),

          this.supabase
            .getClient()
            .from('watched_content')
            .select('*')
            .eq('code', code)
            .single(),

          this.supabase
            .getClient()
            .from('protected_content')
            .select('*')
            .eq('code', code)
            .single(),
        ]);

      if (profileRes.error || !profileRes.data) {
        console.error(`⚠️ User_id for ${username} not found.`);
        return;
      }

      if (protectedContentRes.data) {
        console.log(
          `🛡️ Media ${media_id} is already protected. Updating is_watched=true.`,
        );
        await this.supabase
          .getClient()
          .from('protected_content')
          .update({ is_watched: true })
          .eq('code', code);
        return;
      }

      if (existingReelRes.data) {
        console.log(
          `🔄 This reel already exists in watched_content, checking for updates...`,
        );

        await this.supabase
          .getClient()
          .from('watched_content')
          .update({
            media_id,
            video_url,
            caption,
            created_at,
            updated_at: new Date().toISOString(),
            like_count,
            comment_count,
            play_count,
            duration,
            thumbnail_url,
            code,
            username,
            user_id,
          })
          .eq('code', code)
          .neq('thumbnail_url', thumbnail_url);
        return;
      }

      console.log(`🆕 Inserting new reel in watched_content: ${media_id}`);
      await this.supabase.getClient().from('watched_content').upsert(
        {
          media_id,
          video_url,
          caption,
          created_at,
          updated_at: new Date().toISOString(),
          like_count,
          comment_count,
          play_count,
          duration,
          thumbnail_url,
          code,
          username,
          user_id,
        },
        { onConflict: 'code' },
      );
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
