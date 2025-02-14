import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import { HikerApiClientService } from '../../../api/hiker-api-client/hikerApiClient.service';

@Injectable()
export class ProtectedContentService {
  constructor(
    private readonly db: SupabaseService,
    private readonly hikerApiService: HikerApiClientService,
  ) {}

  async getAllProtectedContent(): Promise<any[]> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('protected_content')
      .select('*');

    if (error) {
      throw new Error(`Error fetching all protected content: ${error.message}`);
    }

    return data;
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

  async addProtectedContent(url: string, username: string): Promise<any> {
    const supabase = this.db.getClient();

    const mediaData = await this.hikerApiService.getMediaInfoByUrl(url);

    if (!mediaData?.media_or_ad?.pk) {
      throw new Error('No valid media found from the provided URL.');
    }

    const mediaOrAd = mediaData.media_or_ad;
    const mediaId = String(mediaOrAd.pk);
    const userId = String(mediaOrAd?.user?.pk);

    const { data: orianeUsers, error: usersError } = await supabase
      .from('oriane_users')
      .select('*')
      .single();

    if (usersError) {
      throw new Error('Error fetching Oriane users.');
    }

    const userInDb = orianeUsers.find(
      (user: any) => user.username === username,
    );

    if (!userInDb) {
      throw new Error(
        `This handle "${username}" does not exist in Oriane database.`,
      );
    }

    if (!userInDb.is_creator) {
      throw new Error(
        `This handle "${username}" exists in the database, but needs to be User or Both role.`,
      );
    }

    const { data: existingProtected, error: protectedError } = await supabase
      .from('protected_content')
      .select('*')
      .eq('media_id', mediaId)
      .single();

    if (protectedError && protectedError.code !== 'PGRST116') {
      throw new Error(
        `Error checking protected content: ${protectedError.message}`,
      );
    }

    if (existingProtected) {
      if (existingProtected.protected_by.includes(username)) {
        throw new Error(`This reel has already been protected by ${username}.`);
      }

      const updatedProtectedBy = [
        ...new Set([...existingProtected.protected_by, username]),
      ];

      const { error: updateError } = await supabase
        .from('protected_content')
        .update({ protected_by: updatedProtectedBy })
        .eq('media_id', mediaId);

      if (updateError) {
        throw new Error(
          `Error updating protected content: ${updateError.message}`,
        );
      }

      return { message: `Content updated: ${username} added as protector.` };
    }

    const contentToSave = {
      user_id: userId,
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
