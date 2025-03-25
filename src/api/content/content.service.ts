import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { AwsS3Service } from '../../aws/aws.s3.service';
import { SupabaseService } from '../../database/supabase.service';
import { ContentCollectorService } from '../../tasks/collector/contentCollector.service';
import { ContentSchedulerService } from '../../tasks/content/content-scheduler.service';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    private readonly db: SupabaseService,
    private readonly contentCollector: ContentCollectorService,
    private readonly contentScheduler: ContentSchedulerService,
    private readonly hikerApiService: HikerApiClientService,
    private readonly configService: ConfigService,
  ) {}
  async getAllContent(
    content_type: 'monitored' | 'watched',
    offset: number,
    limit: number,
    search?: string,
  ) {
    let query = this.db
      .getClient()
      .from('insta_content')
      .select('*', { count: 'estimated' })
      .order('created_at', { ascending: false });

    if (content_type === 'monitored') {
      query = query.eq('is_monitored', true);
    }
    if (content_type === 'watched') {
      query = query.eq('is_watched', true);
    }
    if (search) {
      query = query.ilike('username', `%${search}%`);
    }

    const { count, error: countError } = await query;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (offset >= count) {
      return { data: [], total: count };
    }

    query = query.range(offset, Math.min(offset + limit - 1, count - 1));

    const { data, error } = await query;
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    return {
      data,
      total: count ?? 0,
    };
  }

  async triggerScheduler(): Promise<void> {
    this.logger.log(`📅 Manually triggering scheduled content collection`);

    await this.contentScheduler.fetchWeeklyReels();
    await this.contentScheduler.fetchReelsForReactivatedUsers();
    await this.contentScheduler.fetchReelsForNewWatchedUsers();
  }

  async triggerContentCollection(username: string): Promise<void> {
    this.logger.log(
      `🚀 Manually triggering content collection for ${username}`,
    );

    const { data: user, error } = await this.db
      .getClient()
      .from('oriane_users')
      .select('is_watched, is_deactivated')
      .eq('username', username)
      .single();

    if (error || !user) {
      throw new HttpException(
        `User not found: ${username}`,
        HttpStatus.NOT_FOUND,
      );
    }

    if (user.is_deactivated) {
      throw new HttpException(
        `User ${username} is deactivated, cannot collect content`,
        HttpStatus.FORBIDDEN,
      );
    }

    await this.contentCollector.collectReels(username);
  }

  async updateProtectedParams(): Promise<void> {
    const supabase = this.db.getClient();

    const { data: protectedContent, error } = await supabase
      .from('insta_content')
      .select('media_id, thumbnail_url, code, video_url')
      .eq('is_monitored', true)
      .order('created_at');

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
        if (!mediaData?.media_or_ad?.video_versions?.candidates?.[0]?.url) {
          this.logger.warn(
            `⚠️ No new thumbnail found for media ID: ${content.media_id}`,
          );
          continue;
        }
        const video_url =
          mediaData.media_or_ad.video_versions.candidates[0].url;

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
          .from('insta_content')
          .update({
            thumbnail_url: updatedThumbnail,
            video_url: video_url,
          })
          .eq('code', content.code);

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

    const { data: orianeUser, error: usersError } = await supabase
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();

    console.log({ orianeUser });

    if (usersError) {
      throw new Error('Error fetching Oriane users.');
    }

    if (!orianeUser) {
      return {
        success: false,
        message: `This handle "${username}" does not exist in Oriane database.`,
      };
    }

    if (!orianeUser.is_creator) {
      return {
        success: false,
        message: `This handle "${username}" exists in the database, but needs to be User or Both role.`,
      };
    }

    const mediaData = await this.hikerApiService?.getMediaInfoByUrl(url);

    if (!mediaData?.media_or_ad?.pk) {
      throw new Error('No valid media found from the provided URL.');
    }

    const mediaOrAd = mediaData.media_or_ad;
    const mediaId = String(mediaOrAd.pk);
    const code = mediaOrAd.code;

    const { data: existingWatched, error: watchedError } = await supabase
      .from('insta_content')
      .select('*')
      .eq('code', code)
      .eq('is_watched', true)
      .single();

    if (watchedError && watchedError.code !== 'PGRST116') {
      console.error(
        `❌ Error checking watched content: ${watchedError.message}`,
      );
      throw new Error(
        `Error checking watched content: ${watchedError.message}`,
      );
    }

    if (existingWatched) {
      if (existingWatched.monitored_by.includes(username)) {
        return {
          success: false,
          message: `This content is already monitored by ${username}.`,
        };
      }

      const updatedMonitorizedBy = [
        ...new Set([...(existingWatched.monitored_by || []), username]),
      ];

      const { error: updateError } = await supabase
        .from('insta_content')
        .update({
          is_monitored: true,
          monitored_by: updatedMonitorizedBy,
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
        message: `Content marked as monitored.`,
      };
    } else {
      console.log(
        '⚠️ Content NOT found as watched, proceeding to monitoring...',
      );
    }

    const { data: existingProtected, error: protectedError } = await supabase
      .from('insta_content')
      .select('*')
      .eq('code', code)
      .eq('is_monitored', true)
      .single();

    if (protectedError && protectedError.code !== 'PGRST116') {
      throw new Error(
        `Error checking protected content: ${protectedError.message}`,
      );
    }

    if (existingProtected) {
      if (existingProtected.monitored_by.includes(username)) {
        return {
          success: false,
          message: `This reel has already been protected by ${username}.`,
        };
      }

      const updatedProtectedBy = [
        ...new Set([...existingProtected.monitored_by, username]),
      ];

      const { error: updateError } = await supabase
        .from('insta_content')
        .update({ monitored_by: updatedProtectedBy })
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
      caption: mediaOrAd?.caption?.text || '',
      thumbnail_url: mediaOrAd?.image_versions2?.candidates?.[0]?.url || '',
      like_count: mediaOrAd?.like_count || 0,
      comment_count: mediaOrAd?.comment_count || 0,
      publish_date: new Date(mediaOrAd?.taken_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
      video_url: mediaOrAd?.video_versions?.[0]?.url || null,
      reshare_count: mediaOrAd?.reshare_count || 0,
      ig_play_count: mediaOrAd?.ig_play_count || 0,
      coauthor_producers: mediaOrAd?.coauthor_producers || [],
      status: mediaOrAd?.status || 'Active',
      code: mediaOrAd?.code || '',
      is_watched: false,
      is_monitored: true,
      monitored_by: [username],
    };

    const { data, error } = await supabase
      .from('insta_content')
      .insert(contentToSave)
      .single();

    if (error) {
      throw new Error(`Error creating protected content: ${error.message}`);
    }

    return data;
  }


  async updateWatchedContentTimestamp(): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('global_events')
      .update({ last_content_collector_at: new Date().toISOString() })
      .eq('id', 0)
      .single();
  
    if (error) {
      this.logger.error(`❌ Failed to update watched_users_updates timestamp: ${error.message}`);
      throw new HttpException(
        'Failed to update last execution timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  
    this.logger.log(`🕒 Successfully updated watched_users_updates timestamp`);
  }

  async refreshAllContent(): Promise<{ status: string, message: string, data?: any[] }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
      .select('code')
      .eq('is_deactivated', false);

      if (error) {
        throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
      }

      const codes = data.map((c) => c.code);

      await Promise.all(codes.map(async (code) => {
        await this.refreshContentByCode(code);
      }));

      return { status: 'success', message: `All content refreshed` };
    } catch (error) {
      this.logger.error(`Error refreshing all content: ${error.message}`);
      throw new HttpException('Error refreshing all content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async getRefreshAllContentProgress(): Promise<{ progress: number }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
        .select('*', { count: 'exact', head: true })
        .eq('is_deactivated', false);

      if (error) {
        throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
      }

      const total = data.length;
      const refreshed = data.filter((c) => c.last_refreshed_at).length;

      const progress = Math.round((refreshed / total) * 100 * 100) / 100;

      return { progress };
    } catch (error) {
      this.logger.error(`Error getting refresh all content progress: ${error.message}`);
      throw new HttpException('Error getting refresh all content progress', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async refreshContentByCode(code: string): Promise<{ status: string, message: string, data?: any[] }> {
    const supabase = this.db.getClient();

    const mediaData = await this.hikerApiService.getMediaInfoByCode(code);
    const media = mediaData?.media_or_ad;

    if (!mediaData) {
      return {
        status: 'error',
        message: 'Failed to fetch the content. Invalid code.',
      };
    } else {
      const { data, error } = await supabase
        .from('insta_content')
        .update({
          caption: media?.caption?.text,
          status: mediaData?.status,
          reshare_count: media?.reshare_count,
          ig_play_count: media?.ig_play_count,
          like_count: media?.like_count,
          comment_count: media?.comment_count,
          last_refreshed_at: new Date().toISOString(),
        })
        .eq('code', media?.code);

      if (error) {
        return {
          status: 'error',
          message: String(error),
        };
      }

      return { status: 'success', message: `Content refreshed`, data };
    }
  }

  async updateWatchedUsersContent(): Promise<{ total: number, dispatched: number }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const limit = 1000;
      let offset = 0;
      let totalUsernames = 0;
      let dispatchedUsernames = 0;
  
      const queueUrl = this.configService.get<string>('AWS_SQS_CONTENT_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_CONTENT_URL in environment');
      }
  
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
  
      while (true) {
        const { data: users, error } = await this.db
          .getClient()
          .from('oriane_users')
          .select('username')
          .eq('is_watched', true)
          .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`)
          .range(offset, offset + limit - 1);
  
        if (error) {
          throw new HttpException(
            'Failed to fetch watched users',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
  
        if (!users || users.length === 0) {
          break;
        }
  
        const usernames = users.map((u) => u.username).filter(Boolean);
        totalUsernames += usernames.length;
  
        const batchSize = 10;
        for (let i = 0; i < usernames.length; i += batchSize) {
          const batch = usernames.slice(i, i + batchSize);
          const results = await Promise.all(
            batch.map((username) =>
              awsService.sendMessage({ username })
                .then(() => true)
                .catch((err) => {
                  this.logger.error(`Failed to send message for ${username}: ${err.message}`);
                  return false;
                })
            )
          );
          dispatchedUsernames += results.filter((sent) => sent).length;
        }
  
        offset += limit;
      }
  
      await this.updateWatchedContentTimestamp();
  
      return { total: totalUsernames, dispatched: dispatchedUsernames };
    } catch (error) {
      this.logger.error(`Error updating watched users content: ${error.message}`);
      throw new HttpException(
        'Failed to update watched users content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }  

  async updateWatchedUsersContentByUsername(username: string): Promise<{
    status: string,
    message: string,
  }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { data: user, error: userError } = await this.db
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('username', username)
        .single();

      if (userError || !user) {
        throw new HttpException(
          `User not found: ${username}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const queueUrl = this.configService.get<string>('AWS_SQS_CONTENT_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_CONTENT_URL in environment');
      }

      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();

      await awsService.sendMessage({ username }).catch((err) => {
        this.logger.error(`Failed to send message for ${username}: ${err.message}`);
      });

      return { status: 'success', message: `Content update triggered for ${username}` };
    } catch (error) {
      this.logger.error(`Error updating watched users content: ${error.message}`);
      throw new HttpException(
        `Failed to run update watched user content for ${username}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getUpdateWatchedContentProgress(): Promise<{ progress: number }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(todayStart.getDate() + 1);

    const { count: total, error: totalError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false);

    if (totalError) {
      throw new HttpException('Error fetching total watched users', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const { count: fetchedToday, error: todayError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .gte('last_fetched', todayStart.toISOString())
      .lt('last_fetched', tomorrowStart.toISOString());

    if (todayError) {
      throw new HttpException('Error fetching today-fetched users', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const progress = Math.round((fetchedToday / total) * 100 * 100) / 100;

    return { progress };
  }  

  async extractAllFrames(): Promise<{ message: string }> {
    try {
      const supabase = this.db.getClient();
      const { data, error } = await supabase
        .from('insta_content')
        .select('code')
        .eq('is_deactivated', false)
        .eq('is_extracted', false);
        
      if (error) {
        throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
      }

      const contentToExtract = data.map((c) => c.code);
      
      const queueUrl = this.configService.get<string>('AWS_SQS_FRAMES_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_FRAMES_URL in environment');
      }

      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();

      await Promise.all(
        contentToExtract.map((code) =>
          awsService.sendMessage({ code }).catch((err) => {
            this.logger.error(`Failed to send message for ${code}: ${err.message}`);
          }),
        ),
      );

      return { message: `Extraction started for ${contentToExtract.length} content` };
    } catch (error) {
      this.logger.error(`Error extracting all frames: ${error.message}`);
      throw new HttpException('Error extracting all frames', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  // async extractFramesByCode(code: string): Promise<void> {
  //   const 
  // }

  async getExtractAllFramesProgress(): Promise<{ progress: number }> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_deactivated', false)
      .eq('is_extracted', false);
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const total = data.length;
    const extracted = data.filter((c) => c.is_extracted).length;

    const progress = Math.round((extracted / total) * 100 * 100) / 100;

    return { progress };
  }

   /**
   * For image fetching by ID:
   * - Get the stored S3 key from Supabase.
   * - Generate a pre-signed URL from S3 using the key.
   * - Fetch the image buffer using the signed URL.
   */
   async getImageById(id: string): Promise<Buffer> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('id', id)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.image_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    
    const signedUrl = await awsService.getSignedUrlForKey(key);
    const response = await axios.get(signedUrl, { responseType: 'arraybuffer' });
    return response.data;
  }  

  /**
   * For image fetching by Code:
   * Use the S3 key pattern to download the image buffer.
   */
  async getImageByCode(code: string): Promise<Buffer> {
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    return await awsService.downloadImageFromS3('instagram', code, 'jpg');
  }

  /**
   * For image URL fetching by ID:
   * - Get the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   */
  async getImageUrlById(id: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('id', id)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  
    const rawUrl: string = data.image_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    return signedUrl;
  }  

  /**
   * For image URL fetching by Code:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   */
  async getImageUrlByCode(code: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('code', code)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.image_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    return signedUrl;
  }  

  /**
   * For video fetching by ID:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate a pre-signed URL.
   * - Download the video buffer from that signed URL.
   */
  async getVideoById(id: string): Promise<Buffer> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('id', id)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.video_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    const response = await axios.get(signedUrl, { responseType: 'arraybuffer' });
    return response.data;
  }  

  /**
   * For video fetching by Code:
   * Use the S3 key pattern to download the video buffer.
   */
  async getVideoByCode(code: string): Promise<Buffer> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('code', code)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.video_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    const response = await axios.get(signedUrl, { responseType: 'arraybuffer' });
    return response.data;
  }
  
  /**
   * For video URL fetching by ID:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   */
  async getVideoUrlById(id: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('id', id)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.video_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    return signedUrl;
  }  

  /**
   * For video URL fetching by Code:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   */
  async getVideoUrlByCode(code: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('code', code)
      .single();
    
    if (error) {
      throw new HttpException('Error fetching content', HttpStatus.INTERNAL_SERVER_ERROR);
    }
    
    const rawUrl: string = data.video_url;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }
    
    const awsService = new AwsS3Service(this.configService);
    await awsService.onModuleInit();
    const signedUrl = await awsService.getSignedUrlForKey(key);
    return signedUrl;
  }  
}
