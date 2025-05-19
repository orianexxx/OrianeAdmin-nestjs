import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import axios from 'axios';
import { InstaContent } from '../../entities/content.entity';
import { AwsS3Service } from '../../aws/aws.s3.service';
import { ContentSchedulerService } from '../../tasks/content/content-scheduler.service';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';
import { downloadBufferFromUrl } from '../../utils';
import { OrianeUser } from '../../entities/oriane-user.entity';
import {
  GetAllContentDto,
  GetAllContentResponseDto,
} from './dto/get-all-content.dto';
import {
  RefreshContentResponseDto,
  RefreshContentByCodeDto,
} from './dto/refresh-content.dto';
import {
  AddMonitoredContentDto,
  AddMonitoredContentResponseDto,
} from './dto/add-monitored-content.dto';
import { MediaFetchByIdDto, MediaFetchByCodeDto } from './dto/media-fetch.dto';
import { GetFramesImageDto } from './dto/get-frames-image.dto';
@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    @InjectRepository(InstaContent)
    private readonly contentRepository: Repository<InstaContent>,
    @InjectRepository(OrianeUser)
    private readonly userRepository: Repository<OrianeUser>,
    private readonly contentScheduler: ContentSchedulerService,
    private readonly hikerApiService: HikerApiClientService,
    private readonly configService: ConfigService,
    private readonly awsS3Service: AwsS3Service,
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

  async getAllContent({
    content_type,
    offset,
    limit,
    search,
  }: GetAllContentDto): Promise<GetAllContentResponseDto> {
    const query = this.contentRepository.createQueryBuilder('content');

    if (content_type === 'monitored') {
      query.andWhere('content.is_monitored = :monitored', { monitored: true });
    }

    if (content_type === 'watched') {
      query.andWhere('content.is_watched = :watched', { watched: true });
    }

    if (search) {
      query.andWhere(
        '(content.username ILIKE :search OR content.code ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [data, total] = await query
      .orderBy('content.created_at', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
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
   * Refresh content by code
   * @description This function refreshes content by code by fetching the content from the database and refreshing it.
   * @param code
   * @returns {status: string, message: string, data?: any[]}
   */

  async refreshContentByCode({
    code,
  }: RefreshContentByCodeDto): Promise<RefreshContentResponseDto> {
    const mediaData = await this.hikerApiService.getMediaInfoByCode(code);
    const media = mediaData?.media_or_ad;
    if (!media) {
      throw new HttpException('Invalid content code.', HttpStatus.NOT_FOUND);
    }

    const content = await this.contentRepository.findOne({
      where: { code },
    });
    if (!content) {
      throw new HttpException('Content not found.', HttpStatus.NOT_FOUND);
    }

    await this.contentRepository.update(
      { code },
      {
        caption: media?.caption?.text,
        status: 'active',
        reshareCount: media?.reshare_count,
        igPlayCount: media?.ig_play_count,
        likeCount: media?.like_count,
        commentCount: media?.comment_count,
        updatedAt: new Date(),
      },
    );

    return { success: true, message: 'Content successfully updated' };
  }

  /**
   * Add monitored content
   * @description This function adds monitored content to the database.
   * @param url
   * @param username
   * @returns {status: string, message: string, data?: any[]}
   */
  async addMonitoredContent({
    url,
    username,
  }: AddMonitoredContentDto): Promise<AddMonitoredContentResponseDto> {
    const orianeUser = await this.userRepository.findOne({
      where: { username },
    });

    if (!orianeUser) {
      return {
        success: false,
        message: `This handle "${username}" does not exist in Oriane database.`,
      };
    }

    if (!orianeUser.isCreator) {
      return {
        success: false,
        message: `This handle "${username}" exists in the database, but needs to be a Creator or Both role.`,
      };
    }

    const mediaData = await this.hikerApiService?.getMediaInfoByUrl(url);
    if (!mediaData?.media_or_ad?.pk) {
      throw new Error('No valid media found from the provided URL.');
    }

    const mediaOrAd = mediaData.media_or_ad;
    const mediaId = String(mediaOrAd.pk);
    const code = mediaOrAd.code;

    let existingContent = await this.contentRepository.findOne({
      where: { code, isWatched: true },
    });

    if (existingContent) {
      if (existingContent.monitoredBy?.includes(username)) {
        return {
          success: false,
          message: `This content is already monitored by ${username}.`,
        };
      }

      existingContent.monitoredBy = Array.from(
        new Set([...(existingContent.monitoredBy || []), username]),
      );
      existingContent.isMonitored = true;
      existingContent.updatedAt = new Date();
      await this.contentRepository.save(existingContent);

      return {
        success: true,
        message: `Content marked as monitored.`,
      };
    }

    existingContent = await this.contentRepository.findOne({
      where: { code, isMonitored: true },
    });

    if (existingContent) {
      if (existingContent.monitoredBy?.includes(username)) {
        return {
          success: false,
          message: `This reel has already been protected by ${username}.`,
        };
      }

      existingContent.monitoredBy = Array.from(
        new Set([...(existingContent.monitoredBy || []), username]),
      );
      await this.contentRepository.save(existingContent);

      return {
        success: true,
        message: `Content updated: ${username} added as protector.`,
      };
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

    const contentToSave = this.contentRepository.create({
      userId: mediaOrAd?.user?.pk || null,
      username: mediaOrAd?.user?.username || '',
      mediaId: mediaId,
      caption: mediaOrAd?.caption?.text || '',
      imageUrl: imageS3Url,
      videoUrl: videoS3Url,
      likeCount: mediaOrAd?.like_count || 0,
      commentCount: mediaOrAd?.comment_count || 0,
      publishDate: new Date(mediaOrAd?.taken_at * 1000),
      updatedAt: new Date(),
      reshareCount: mediaOrAd?.reshare_count || 0,
      igPlayCount: mediaOrAd?.ig_play_count || 0,
      coauthorProducers:
        mediaOrAd?.coauthor_producers?.map(
          (e: { username: string }) => e?.username,
        ) || [],
      status: mediaOrAd?.status || 'Active',
      code: mediaOrAd?.code || '',
      isWatched: false,
      isMonitored: true,
      monitoredBy: [username],
    });

    await this.contentRepository.save(contentToSave);

    return {
      success: true,
      message: 'Content has been successfully protected and monitored.',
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
  async getImageById({ id }: MediaFetchByIdDto): Promise<Buffer> {
    const content = await this.contentRepository.findOne({
      where: { id },
      select: ['imageUrl'],
    });

    if (!content) {
      throw new HttpException(
        'Error fetching content: Not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const rawUrl: string = content.imageUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');

    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;
    let key = rawUrl;

    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);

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
  async getImageByCode({ code }: MediaFetchByCodeDto): Promise<Buffer> {
    return await this.awsS3Service.downloadImageFromS3(
      'instagram',
      code,
      'jpg',
    );
  }

  /**
   * For image URL fetching by ID:
   * - Get the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   * @param id
   * @returns {string}
   */

  async getImageUrlById({ id }: MediaFetchByIdDto): Promise<string> {
    const content = await this.contentRepository.findOne({
      where: { id },
      select: ['imageUrl'],
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.imageUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    // Asegurándonos que el servicio de S3 esté inicializado
    await this.awsS3Service.onModuleInit();
    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
    return signedUrl;
  }

  /**
   * For image URL fetching by Code:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   * @param code
   * @returns {string}
   */

  async getImageUrlByCode({ code }: MediaFetchByCodeDto): Promise<string> {
    const content = await this.contentRepository.findOne({
      where: { code },
      select: ['imageUrl'],
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.imageUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    // Asegurándonos que el servicio de S3 esté inicializado
    await this.awsS3Service.onModuleInit();
    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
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
  async getVideoById({ id }: MediaFetchByIdDto): Promise<Buffer> {
    const content = await this.contentRepository.findOne({
      where: { id },
      select: ['videoUrl'],
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.videoUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
    const response = await axios.get(signedUrl, {
      responseType: 'arraybuffer',
    });

    return response.data;
  }

  /**
   * For video fetching by Code:
   * Use the S3 key pattern to download the video buffer.
   */

  async getVideoByCode({ code }: MediaFetchByCodeDto): Promise<Buffer> {
    const content = await this.contentRepository.findOne({
      where: { code },
      select: ['videoUrl'], // Propiedad en camel case según la Entity
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.videoUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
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
  async getVideoUrlById({ id }: MediaFetchByIdDto): Promise<string> {
    const content = await this.contentRepository.findOne({
      where: { id },
      select: ['videoUrl'], // Propiedad en camel case según la Entity
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.videoUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
    return signedUrl;
  }

  /**
   * For video URL fetching by Code:
   * - Retrieve the stored S3 key from Supabase.
   * - Generate and return a pre-signed URL.
   * @param code
   * @returns {string}
   */
  async getVideoUrlByCode({ code }: MediaFetchByCodeDto): Promise<string> {
    const content = await this.contentRepository.findOne({
      where: { code },
      select: ['videoUrl'], // Propiedad en camel case según la Entity
    });

    if (!content) {
      throw new HttpException('Content not found', HttpStatus.NOT_FOUND);
    }

    const rawUrl: string = content.videoUrl;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    const region = this.configService.get<string>('AWS_REGION');
    const expectedPrefix = `https://${bucket}.s3.${region}.amazonaws.com/`;

    let key = rawUrl;
    if (rawUrl.startsWith(expectedPrefix)) {
      key = rawUrl.substring(expectedPrefix.length);
    }

    const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
    return signedUrl;
  }

  /**
   * Get publish_date by code
   * @param code
   * @returns {Promise<any>}
   */
  async getPublishDateByCode({
    code,
  }: MediaFetchByCodeDto): Promise<Date | null> {
    const content = await this.contentRepository.findOne({
      where: { code },
      select: ['publishDate'], // Propiedad en camel case según la Entity
    });

    return content ? content.publishDate : null;
  }

  /**
   * Get frames image by code and frame number
   * @param code
   * @param frame_number
   * @param extension
   * @returns {Promise<string>}
   */

  async getFramesImage({
    code,
    frameNumber,
    platform = 'instagram',
    extension = 'jpg',
  }: GetFramesImageDto): Promise<string> {
    try {
      const key = `${platform}/${code}/frames/${frameNumber}.${extension}`;
      const signedUrl = await this.awsS3Service.getSignedUrlForKey(key);
      return signedUrl;
    } catch (error) {
      this.logger.error(
        `Error getting frame image for code ${code}, frame ${frameNumber}: ${error.message}`,
      );
      throw new HttpException('Frame image not found', HttpStatus.NOT_FOUND);
    }
  }

  /**
   * Delete content by code
   * @param code
   * @returns {Promise<void>}
   */

  async deleteContent({ code }: MediaFetchByCodeDto): Promise<void> {
    const result = await this.contentRepository.delete({ code });

    if (result.affected === 0) {
      throw new HttpException(
        'Error deleting content: Content not found',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * Delete content by id
   * @param id
   * @returns {Promise<void>}
   */

  async deleteContentById({ id }: MediaFetchByIdDto): Promise<void> {
    const result = await this.contentRepository.delete({ id });

    if (result.affected === 0) {
      throw new HttpException(
        'Error deleting content: Content not found',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * Get content count
   * @returns {Promise<number>}
   */

  async getContentCount(): Promise<number> {
    try {
      const count = await this.contentRepository.count();
      return count;
    } catch (error) {
      console.error('Error fetching content count:', error);
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get monitored content count
   * @returns {Promise<number>}
   */

  async getMonitoredContentCount(): Promise<number> {
    try {
      const count = await this.contentRepository.count({
        where: { isMonitored: true },
      });
      return count;
    } catch (error) {
      console.error('Error fetching monitored content count:', error);
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get watched content count
   * @returns {Promise<number>}
   */

  async getWatchedContentCount(): Promise<number> {
    try {
      const count = await this.contentRepository.count({
        where: { isWatched: true },
      });
      return count;
    } catch (error) {
      console.error('Error fetching watched content count:', error);
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get downloaded videos count
   * @returns {Promise<number>}
   */
  async getDownloadedVideosCount(): Promise<number> {
    try {
      const count = await this.contentRepository.count({
        where: { isDownloaded: true },
      });
      return count;
    } catch (error) {
      console.error('Error fetching downloaded videos count:', error);
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get extracted videos count
   * @returns {Promise<number>}
   */
  async getExtractedVideosCount(): Promise<number> {
    try {
      const count = await this.contentRepository.count({
        where: { isExtracted: true },
      });
      return count;
    } catch (error) {
      console.error('Error fetching extracted videos count:', error);
      throw new HttpException(
        'Error fetching content count',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
