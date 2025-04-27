import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { AwsS3Service } from '../../aws/aws.s3.service';
import { SupabaseService } from '../../database/supabase.service';
import { ContentCollectorService } from '../../tasks/collector/contentCollector.service';
import { ContentSchedulerService } from '../../tasks/content/content-scheduler.service';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';
import { downloadBufferFromUrl } from '../../utils';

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

  /**
   * Get all content
   * @description This function gets all content from the database.
   * @param content_type
   * @param offset
   * @param limit
   * @param search
   * @returns {status: string, message: string, data?: any[]}
   */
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
      query = query.or(`username.ilike.%${search}%,code.ilike.%${search}%`);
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
      total: count || 0,
    };
  }

  /**
   * Trigger scheduler
   * @description This function triggers the scheduler for the content collection.
   * @returns {status: string, message: string, data?: any[]}
   */
  async triggerScheduler(): Promise<void> {
    this.logger.log(`📅 Manually triggering scheduled content collection`);
    await this.contentScheduler.fetchWeeklyReels();
    await this.contentScheduler.fetchReelsForReactivatedUsers();
    await this.contentScheduler.fetchReelsForNewWatchedUsers();
  }

  /**
   * Trigger content collection
   * @description This function triggers the content collection for a specific username.
   * @param username
   * @returns {status: string, message: string, data?: any[]}
   */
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

  /**
   * Refresh content by code
   * @description This function refreshes content by code by fetching the content from the database and refreshing it.
   * @param code
   * @returns {status: string, message: string, data?: any[]}
   */
  async refreshContentByCode(
    code: string,
  ): Promise<{ success: boolean; message: string }> {
    const supabase = this.db.getClient();
    const mediaData = await this.hikerApiService.getMediaInfoByCode(code);
    const media = mediaData?.media_or_ad;
    if (!mediaData) {
      return {
        success: false,
        message: 'Failed to fetch the content. Invalid code.',
      };
    } else {
      const { error } = await supabase
        .from('insta_content')
        .update({
          caption: media?.caption?.text,
          status: mediaData?.status,
          reshare_count: media?.reshare_count,
          ig_play_count: media?.ig_play_count,
          like_count: media?.like_count,
          comment_count: media?.comment_count,
        })
        .eq('code', media?.code);
      if (error) {
        return {
          success: false,
          message: error.message,
        };
      }
      return {
        success: true,
        message: 'Content successfully updated',
      };
    }
  }

  /**
   * Add monitored content
   * @description This function adds monitored content to the database.
   * @param url
   * @param username
   * @returns {status: string, message: string, data?: any[]}
   */
  async addMonitoredContent(url: string, username: string): Promise<any> {
    const supabase = this.db.getClient();
    const { data: orianeUser, error: usersError } = await supabase
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();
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
      if ((existingWatched.monitored_by || []).includes(username)) {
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
    const downloadImageUrl = mediaOrAd?.image_versions2?.candidates?.[0]?.url;
    const downloadVideoUrl = mediaOrAd?.video_versions?.[0]?.url;
    const [imageBuffer, videoBuffer] = await Promise.all([
      downloadBufferFromUrl(downloadImageUrl),
      downloadBufferFromUrl(downloadVideoUrl),
    ]);
    const awsS3Service = new AwsS3Service(this.configService);
    await awsS3Service.onModuleInit();
    const imageKey = `instagram/${code}/image.jpg`;
    const videoKey = `instagram/${code}/video.mp4`;
    const [imageS3Url, videoS3Url] = await Promise.all([
      awsS3Service.uploadBufferToS3(imageBuffer, imageKey, 'image/jpeg'),
      awsS3Service.uploadBufferToS3(videoBuffer, videoKey, 'video/mp4'),
    ]);
    const contentToSave = {
      user_id: mediaOrAd?.user?.pk || null,
      username: mediaOrAd?.user?.username || '',
      media_id: mediaId,
      caption: mediaOrAd?.caption?.text || '',
      image_url: imageS3Url,
      video_url: videoS3Url,
      like_count: mediaOrAd?.like_count || 0,
      comment_count: mediaOrAd?.comment_count || 0,
      publish_date: new Date(mediaOrAd?.taken_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
      reshare_count: mediaOrAd?.reshare_count || 0,
      ig_play_count: mediaOrAd?.ig_play_count || 0,
      coauthor_producers:
        mediaOrAd?.coauthor_producers?.map(
          (e: { username: string }) => e?.username,
        ) || [],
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

  /**
   * Add monitored content
   * @description This function adds monitored content to the database.
   * @param url
   * @param username
   * @returns {status: string, message: string, data?: any[]}
   */
  async updateWatchedContentTimestamp(): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('global_events')
      .update({ last_content_collector_at: new Date().toISOString() })
      .eq('id', 0)
      .single();
    if (error) {
      this.logger.error(
        `❌ Failed to update watched_users_updates timestamp: ${error.message}`,
      );
      throw new HttpException(
        'Failed to update last execution timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    this.logger.log(`🕒 Successfully updated watched_users_updates timestamp`);
  }

  /**
   * @description This function gets the last content collector timestamp from the database.
   * @returns {string}
   */
  async getLastContentCollectorTimestamp(): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('global_events')
      .select('last_content_collector_at')
      .eq('id', 0)
      .single();
    if (error) {
      throw new HttpException(
        'Failed to get last content collector timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data?.last_content_collector_at || null;
  }

  /**
   * Update watched users content
   * @description This function updates the watched users content by fetching the users from the database
   *   (and counting them first) and then sending them—page by page—to SQS,
   *   with per‑message error handling.
   * @param debug  If true, emit detailed debug logs
   * @returns {total: number, dispatched: number, success: boolean, message: string}
   */
  async updateWatchedUsersContent(debug = false): Promise<{
    total: number;
    dispatched: number;
    errors: number;
    success: boolean;
    message: string;
  }> {
    const limit = 1000;
    let dispatchedUsernames = 0;

    // 1) Init SQS
    const queueUrl = this.configService.get<string>('AWS_SQS_CONTENT_URL');
    if (!queueUrl)
      throw new Error('Missing AWS_SQS_CONTENT_URL in environment');
    const awsService = new AwsSqsService(this.configService, queueUrl);
    await awsService.onModuleInit();

    // 2) Build date‐cutoff
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (debug) this.logger.debug(`cutoff = ${today.toISOString()}`);

    // 3) Count total
    const countQuery = this.db
      .getClient()
      .from('oriane_users')
      .select('username', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false)
      .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`);

    if (debug) this.logger.debug(`running count query…`);
    const { count: totalUsers, error: countErr } = await countQuery;
    if (countErr) {
      this.logger.error(`Count failed: ${countErr.message}`);
      throw new HttpException(
        'Failed to count watched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    if (debug) this.logger.debug(`totalUsers = ${totalUsers}`);

    // 4) Page through everyone
    for (let offset = 0; offset < (totalUsers ?? 0); offset += limit) {
      if (debug) this.logger.debug(`fetching users offset=${offset}`);

      const { data: users, error: fetchErr } = await this.db
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('is_watched', true)
        .eq('is_deactivated', false)
        .eq('state_error', false)
        .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`)
        .range(offset, offset + limit - 1);

      if (fetchErr) {
        this.logger.error(
          `Fetch failed at offset ${offset}: ${fetchErr.message}`,
        );
        continue;
      }
      if (!users?.length) {
        if (debug)
          this.logger.debug(`o users at offset ${offset}, done paging`);
        break;
      }
      if (debug) this.logger.debug(`got ${users.length} users`);

      for (const { username } of users) {
        if (!username) continue;
        if (debug) this.logger.debug(`sending for ${username}`);
        try {
          await awsService.sendMessage({ username });
          dispatchedUsernames++;
          if (debug) this.logger.debug(`successfully sent ${username}`);
        } catch (err: any) {
          this.logger.error(
            `Failed to send message for ${username}: ${err.message || err}`,
          );
        }
      }
    }

    // 6) Stamp last‐run
    await this.updateWatchedContentTimestamp();

    // 7) Return
    const total = totalUsers || 0;
    const dispatched = dispatchedUsernames;
    const success = total > 0 && dispatched > 0;
    return {
      total,
      dispatched,
      errors: total - dispatched,
      success,
      message: success
        ? `Successfully dispatched ${dispatched} out of ${total} users for content update`
        : `Dispatched ${dispatched} out of ${total} users (check logs for failures)`,
    };
  }

  /**
   * Update watched users content by username
   * @param username
   * @description This function updates the watched users content by fetching the user from the database and sending them to the queue.
   * It also updates the timestamp of the watched users updates.
   * @returns {status: string, message: string}
   */
  async updateWatchedUsersContentByUsername(username: string): Promise<{
    success: boolean;
    message: string;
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
        this.logger.error(
          `Failed to send message for ${username}: ${err.message}`,
        );
      });
      return {
        success: true,
        message: `Content update triggered for ${username}`,
      };
    } catch (error) {
      this.logger.error(
        `Error updating watched users content: ${error.message}`,
      );
      return {
        success: false,
        message: `Failed to run update watched user content for ${username}`,
      };
    }
  }

  /**
   * Get the progress of the update watched users content
   * @description This function gets the progress of the update watched users content by fetching the total number of watched users and the number of users fetched today.
   * @returns {total: number, fetched: number, progress: number}
   */
  async getUpdateWatchedContentProgress(): Promise<{
    total: number;
    fetched: number;
    progress: number;
  }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(todayStart.getDate() + 1);
    const { count: total, error: totalError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false);
    if (totalError) {
      throw new HttpException(
        'Error fetching total watched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const { count: fetchedToday, error: todayError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false)
      .gte('last_fetched', todayStart.toISOString())
      .lt('last_fetched', tomorrowStart.toISOString());
    if (todayError) {
      throw new HttpException(
        'Error fetching today-fetched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const progress = Math.round((fetchedToday / total) * 100 * 100) / 100;
    return {
      total,
      fetched: fetchedToday,
      progress,
    };
  }

  /**
   * For image fetching by ID:
   * - Get the stored S3 key from Supabase.
   * - Generate a pre-signed URL from S3 using the key.
   * - Fetch the image buffer using the signed URL.
   * @param id
   * @returns {Buffer}
   */
  async getImageById(id: string): Promise<Buffer> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('id', id)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
    const response = await axios.get(signedUrl, {
      responseType: 'arraybuffer',
    });
    return response.data;
  }

  /**
   * For image fetching by Code:
   * Use the S3 key pattern to download the image buffer.
   * @param code
   * @returns {Buffer}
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
   * @param id
   * @returns {string}
   */
  async getImageUrlById(id: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('id', id)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
   * @param code
   * @returns {string}
   */
  async getImageUrlByCode(code: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('image_url')
      .eq('code', code)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
   * @param id
   * @returns {Buffer}
   */
  async getVideoById(id: string): Promise<Buffer> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('id', id)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
    const response = await axios.get(signedUrl, {
      responseType: 'arraybuffer',
    });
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
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
    const response = await axios.get(signedUrl, {
      responseType: 'arraybuffer',
    });
    return response.data;
  }

  /**
   * For video URL fetching by ID:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   * @param id
   * @returns {string}
   */
  async getVideoUrlById(id: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('id', id)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
   * @param code
   * @returns {string}
   */
  async getVideoUrlByCode(code: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('video_url')
      .eq('code', code)
      .single();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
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
   * Get publish_date by code
   * @param code
   * @returns {Promise<any>}
   */
  async getPublishDateByCode(code: string): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('insta_content')
      .select('publish_date')
      .eq('code', code)
      .maybeSingle();
    if (error) {
      throw new HttpException(
        'Error fetching content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data.publish_date;
  }

  /**
   * Get frames image by code and frame number
   * @param code
   * @param frame_number
   * @param extension
   * @returns {Promise<string>}
   */
  async getFramesImage(
    code: string,
    frame_number: number,
    platform: 'instagram' | 'tiktok' = 'instagram',
    extension: string = 'jpg',
  ): Promise<string> {
    try {
      const key = `${platform}/${code}/frames/${frame_number}.${extension}`;
      const awsService = new AwsS3Service(this.configService);
      await awsService.onModuleInit();
      const signedUrl = await awsService.getSignedUrlForKey(key);
      return signedUrl;
    } catch (error) {
      this.logger.error(
        `Error getting frame image for code ${code}, frame ${frame_number}: ${error.message}`,
      );
      throw new HttpException('Frame image not found', HttpStatus.NOT_FOUND);
    }
  }

  /**
   * Delete content by code
   * @param code
   * @returns {Promise<void>}
   */
  async deleteContent(code: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('insta_content')
      .delete()
      .eq('code', code);
    if (error) {
      throw new HttpException(
        'Error deleting content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Delete content by id
   * @param id
   * @returns {Promise<void>}
   */
  async deleteContentById(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('insta_content')
      .delete()
      .eq('id', id);
    if (error) {
      throw new HttpException(
        'Error deleting content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get content count
   * @returns {Promise<number>}
   */
  async getContentCount(): Promise<number> {
    const supabase = this.db.getClient();
    const { count, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true });
    if (error) {
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return count || 0;
  }

  /**
   * Get monitored content count
   * @returns {Promise<number>}
   */
  async getMonitoredContentCount(): Promise<number> {
    const supabase = this.db.getClient();
    const { count, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_monitored', true);
    if (error) {
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return count || 0;
  }

  /**
   * Get watched content count
   * @returns {Promise<number>}
   */
  async getWatchedContentCount(): Promise<number> {
    const supabase = this.db.getClient();
    const { count, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true);
    if (error) {
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return count || 0;
  }

  /**
   * Get downloaded videos count
   * @returns {Promise<number>}
   */
  async getDownloadedVideosCount(): Promise<number> {
    const supabase = this.db.getClient();
    const { count, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_downloaded', true);
    if (error) {
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return count || 0;
  }

  /**
   * Get extracted videos count
   * @returns {Promise<number>}
   */
  async getExtractedVideosCount(): Promise<number> {
    const supabase = this.db.getClient();
    const { count, error } = await supabase
      .from('insta_content')
      .select('*', { count: 'exact', head: true })
      .eq('is_extracted', true);
    if (error) {
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return count || 0;
  }
}
