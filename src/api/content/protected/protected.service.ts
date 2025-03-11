import { Injectable, Logger, HttpStatus, HttpException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../../database/supabase.service';
import { HikerApiClientService } from '../../../api/hiker-api-client/hikerApiClient.service';

@Injectable()
export class ProtectedContentService {
  private readonly logger = new Logger(ProtectedContentService.name);
  constructor(
    private readonly db: SupabaseService,
    private readonly hikerApiService: HikerApiClientService,
  ) {}
  async getProtectedContent(offset: number, limit: number, search?: string) {
    let protectedQuery = this.db
      .getClient()
      .from('protected_content')
      .select(
        'id, username, coauthor_producers, caption, updated_at, status, code, is_watched, thumbnail_url, created_at, ig_play_count, protected_by, reshare_count, comment_count, like_count',
        { count: 'exact' },
      )
      .order('created_at', { ascending: false });

    if (search) {
      protectedQuery = protectedQuery.ilike('username', `%${search}%`);
    }

    const { count: protectedCount, error: countError } = await protectedQuery;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (offset >= protectedCount) {
      return { data: [], total: protectedCount };
    }

    protectedQuery = protectedQuery.range(
      offset,
      Math.min(offset + limit - 1, protectedCount - 1),
    );

    const { data: protectedData, error } = await protectedQuery;
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    let watchedQuery = this.db
      .getClient()
      .from('watched_content')
      .select(
        'id, username, coauthor_producers, caption, updated_at, status, code, is_monitorized, thumbnail_url, created_at, ig_play_count, monitorized_by, reshare_count, comment_count, like_count',
        { count: 'exact' },
      )
      .eq('is_monitorized', true)
      .order('created_at', { ascending: false });

    const { count: watchedCount, error: watchedCountError } =
      await watchedQuery;
    if (watchedCountError) {
      throw new HttpException(
        watchedCountError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    watchedQuery = watchedQuery.range(
      offset,
      Math.min(offset + limit - 1, watchedCount - 1),
    );

    const { data: watchedData, error: watchedError } = await watchedQuery;
    if (watchedError) {
      throw new HttpException(
        watchedError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const combinedData = [...protectedData, ...watchedData];

    return {
      data: combinedData,
      total: (protectedCount ?? 0) + (watchedCount ?? 0),
    };
  }

  async getAllProtectedContentById(
    userId: number,
    searchTerm: string = '',
    offset: number = 0,
    limit: number = 10,
  ): Promise<{ contents: any[]; total: number }> {
    const supabase = this.db.getClient();

    const { data, error, count } = await supabase
      .from('protected_content')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .ilike('caption', `%${searchTerm}%`)
      .range(offset, offset + limit - 1);

    if (error) {
      throw new Error(`Error fetching protected content: ${error.message}`);
    }

    return { contents: data || [], total: count || 0 };
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async updateThumbnailsCron(): Promise<void> {
    this.logger.log('⏳ Running scheduled thumbnail update...');
    await this.updateThumbnails();
  }

  async updateThumbnails(): Promise<void> {
    const supabase = this.db.getClient();

    const { data: protectedContent, error } = await supabase
      .from('protected_content')
      .select('media_id, thumbnail_url, code');

    if (error) {
      this.logger.error(
        `❌ Error fetching protected content: ${error.message}`,
      );
      return;
    }

    this.logger.log(
      `🔍 Found ${protectedContent.length} protected content items.`,
    );

    for (const content of protectedContent) {
      try {
        this.logger.log(
          `🔄 Fetching updated thumbnail for media ID: ${content.media_id}`,
        );
        if (!content.code) {
          this.logger.warn(
            `⚠️ No shortcode found for media ID: ${content.media_id}`,
          );
          continue;
        }
        const postUrl = `https://www.instagram.com/reel/${content.code}/`;
        const mediaData = await this.hikerApiService.getMediaInfoByUrl(postUrl);

        if (!mediaData?.media_or_ad?.image_versions2?.candidates?.[0]?.url) {
          this.logger.warn(
            `⚠️ No new thumbnail found for media ID: ${content.media_id}`,
          );
          continue;
        }

        const updatedThumbnail =
          mediaData.media_or_ad.image_versions2.candidates[0].url;

        if (updatedThumbnail === content.thumbnail_url) {
          this.logger.log(
            `✅ Thumbnail is already up-to-date for media ID: ${content.media_id}`,
          );
          continue;
        }

        const { error: updateError } = await supabase
          .from('protected_content')
          .update({
            thumbnail_url: updatedThumbnail,
          })
          .eq('media_id', content.media_id);

        if (updateError) {
          this.logger.error(
            `❌ Error updating thumbnail for ${content.media_id}: ${updateError.message}`,
          );
        } else {
          this.logger.log(
            `✅ Thumbnail updated for media ID: ${content.media_id}`,
          );
        }
      } catch (err) {
        this.logger.error(
          `❌ Error processing media ID ${content.media_id}: ${err.message}`,
        );
      }
    }
  }

  async addProtectedContent(url: string, username: string): Promise<any> {
    const supabase = this.db.getClient();

    const mediaData = await this.hikerApiService?.getMediaInfoByUrl(url);

    if (!mediaData?.media_or_ad?.pk) {
      throw new Error('No valid media found from the provided URL.');
    }

    const mediaOrAd = mediaData.media_or_ad;
    const mediaId = String(mediaOrAd.pk);
    const code = mediaOrAd.code;

    const { data: orianeUsers, error: usersError } = await supabase
      .from('oriane_users')
      .select('*');

    if (usersError) {
      throw new Error('Error fetching Oriane users.');
    }

    const userInDb = orianeUsers.find(
      (user: any) => user.username === username,
    );

    if (!userInDb) {
      return {
        success: false,
        message: `This handle "${username}" does not exist in Oriane database.`,
      };
    }

    if (!userInDb.is_creator) {
      return {
        success: false,
        message: `This handle "${username}" exists in the database, but needs to be User or Both role.`,
      };
    }

    const { data: existingWatched, error: watchedError } = await supabase
      .from('watched_content')
      .select('*')
      .eq('code', code)
      .single();
    console.log('🔴 Error en la consulta:', watchedError);
    console.log('🟠 Watched Content Fetch Result:', existingWatched);

    if (watchedError && watchedError.code !== 'PGRST116') {
      console.error(
        `❌ Error checking watched content: ${watchedError.message}`,
      );
      throw new Error(
        `Error checking watched content: ${watchedError.message}`,
      );
    }

    if (existingWatched) {
      if (existingWatched.monitorized_by.includes(username)) {
        return {
          success: false,
          message: `This content is already monitored by ${username}.`,
        };
      }

      const updatedMonitorizedBy = [
        ...new Set([...(existingWatched.monitorized_by || []), username]),
      ];

      const { error: updateError } = await supabase
        .from('watched_content')
        .update({
          is_monitorized: true,
          monitorized_by: updatedMonitorizedBy,
          updated_at: new Date().toISOString(),
        })
        .eq('code', code);

      if (updateError) {
        throw new Error(
          `Error updating watched content: ${updateError.message}`,
        );
      }

      return {
        success: true,
        message: `Content marked as monitored in watched_content.`,
      };
    } else {
      console.log(
        '⚠️ Content NOT found in watched_content, proceeding to protected_content...',
      );
    }

    const { data: existingProtected, error: protectedError } = await supabase
      .from('protected_content')
      .select('*')
      .eq('code', code)
      .single();

    if (protectedError && protectedError.code !== 'PGRST116') {
      throw new Error(
        `Error checking protected content: ${protectedError.message}`,
      );
    }

    if (existingProtected) {
      if (existingProtected.protected_by.includes(username)) {
        return {
          success: false,
          message: `This reel has already been protected by ${username}.`,
        };
      }

      const updatedProtectedBy = [
        ...new Set([...existingProtected.protected_by, username]),
      ];

      const { error: updateError } = await supabase
        .from('protected_content')
        .update({ protected_by: updatedProtectedBy })
        .eq('code', code);

      if (updateError) {
        throw new Error(
          `Error updating protected content: ${updateError.message}`,
        );
      }

      return { message: `Content updated: ${username} added as protector.` };
    }

    const contentToSave = {
      user_id: mediaOrAd?.user?.pk || null,
      username: mediaOrAd?.user?.username || '',
      media_id: mediaId,
      media_type: mediaOrAd?.media_type || null,
      caption: mediaOrAd?.caption?.text || '',
      thumbnail_url: mediaOrAd?.image_versions2?.candidates?.[0]?.url || '',
      like_count: mediaOrAd?.like_count || 0,
      comment_count: mediaOrAd?.comment_count || 0,
      views_count: mediaOrAd?.view_count || 0,
      created_at: new Date(mediaOrAd?.taken_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
      video_url: mediaOrAd?.video_versions?.[0]?.url || null,
      duration: mediaOrAd?.video_duration || 0,
      play_count: mediaOrAd?.play_count || 0,
      reshare_count: mediaOrAd?.reshare_count || 0,
      ig_play_count: mediaOrAd?.ig_play_count || 0,
      fb_play_count: mediaOrAd?.fb_aggregated_like_count || 0,
      engagement_rate: mediaOrAd?.engagement_rate || null,
      coauthor_producers: mediaOrAd?.coauthor_producers || [],
      status: mediaOrAd?.status || 'Active',
      code: mediaOrAd?.code || '',
      is_watched: false,
      protected_date: new Date().toISOString(),
      protected_by: [username],
    };

    const { data, error } = await supabase
      .from('protected_content')
      .insert(contentToSave)
      .single();

    if (error) {
      throw new Error(`Error creating protected content: ${error.message}`);
    }

    return data;
  }

  async updateProtectedContent(mediaId: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .update(content)
      .eq('media_id', mediaId)
      .single();

    if (error) {
      throw new Error(`Error updating protected content: ${error.message}`);
    }

    return data;
  }

  async updateProtectedContentById(id: string, content: any): Promise<any> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .update(content)
      .eq('id', id)
      .single();

    if (error) {
      throw new Error(`Error updating protected content: ${error.message}`);
    }

    return data;
  }

  async deleteProtectedContent(id: string): Promise<void> {
    const supabase = this.db.getClient();

    const { error } = await supabase
      .from('protected_content')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(`Error deleting protected content: ${error.message}`);
    }
  }
}
