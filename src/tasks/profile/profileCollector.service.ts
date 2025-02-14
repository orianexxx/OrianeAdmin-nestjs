import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';
import { SupabaseService } from '../../database/supabase.service';
import { retry } from '../../utils';
import { EngagementService } from '../engagement/engagement.service';
import { MetricsService } from '../metrics/metrics.service';
import { JobManagerService } from '../../api/logs/log-manager.service';
import {
  CircuitBreaker,
  CircuitBreakerError,
} from '../../utils/circuitBreaker';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ProfileCollectorService {
  private readonly logger = new Logger(ProfileCollectorService.name);
  private readonly circuitBreaker: CircuitBreaker;

  constructor(
    private readonly engagementService: EngagementService,
    private readonly metricsService: MetricsService,
    private readonly hikerApiClient: HikerApiClientService,
    private readonly supabase: SupabaseService,
    private readonly jobManager: JobManagerService,
  ) {
    this.circuitBreaker = new CircuitBreaker(
      {
        failureThreshold: 3,
        successThreshold: 2,
        timeout: 30000,
        name: 'ProfileCollector',
      },
      this.metricsService,
    );
  }

  async collectProfile(
    username: string,
    isCreator: boolean,
    environment: string = 'production',
  ): Promise<boolean> {
    this.logger.log(`Starting profile collection for ${username}`);

    const logId = await this.jobManager.createLog(
      'PROFILE_COLLECTION',
      username,
      environment,
    );

    try {
      const userProfileResponse = await this.circuitBreaker.execute(() =>
        retry(() => this.hikerApiClient.getUserByUsername(username)),
      );

      const userProfile = userProfileResponse?.user;

      if (!userProfile) {
        throw new HttpException('User profile not found', HttpStatus.NOT_FOUND);
      }

      await this.jobManager.addInfoLog(
        logId,
        `Fetched profile for ${username}`,
      );

      const profilePicUrl =
        userProfile.profile_pic_url_hd || userProfile.profile_pic_url;

      const { engagementRate, averageLikes, averageComments } =
        await this.engagementService.calculateEngagementMetrics(
          {
            media_count: userProfile.media_count,
            follower_count: userProfile.follower_count,
            average_likes: userProfile.average_like_count,
            average_comments: userProfile.average_comment_count,
          },
          environment,
        );

      const { data: relatedUser, error: userError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('id')
        .eq('username', username)
        .single();

      if (userError || !relatedUser) {
        throw new HttpException(
          `Related user not found for username: ${username}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const { error } = await this.supabase
        .getClient()
        .from('insta_profiles')
        .upsert(
          {
            id: uuidv4(),
            user_id: userProfile.pk,
            username: userProfile.username,
            full_name: userProfile.full_name,
            biography: userProfile.biography,
            followers_count: userProfile.follower_count,
            following_count: userProfile.following_count,
            media_count: userProfile.media_count,
            is_verified: userProfile.is_verified,
            is_private: userProfile.is_private,
            profile_pic: profilePicUrl,
            public_email: userProfile.public_email,
            external_url: userProfile.external_url,
            engagement_rate: engagementRate,
            average_likes: averageLikes,
            average_comments: averageComments,
            oriane_user_id: relatedUser.id,
            platform: 'Instagram',
          },
          { onConflict: 'username' },
        );

      if (error) {
        this.logger.error(
          `Error upserting profile for ${username}: ${error.message}`,
        );
        throw new HttpException(
          `Failed to save profile data`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.jobManager.addInfoLog(
        logId,
        `Profile for ${username} saved successfully in insta_profiles`,
      );
      await this.jobManager.updateLogStatus(logId, 'COMPLETED');

      this.metricsService.emitMetric('HikerApiGetUserProfileSuccess', 1);
      this.metricsService.emitMetric('ProfileCollectionCompleted', 1);

      this.logger.log(
        `Profile for ${username} saved successfully in insta_profiles`,
      );

      return true;
    } catch (error) {
      if (error instanceof CircuitBreakerError) {
        this.logger.error(`Circuit breaker opened for ${username}`);
        await this.jobManager.updateLogStatus(
          logId,
          'FAILED',
          `Circuit breaker opened for ${username}`,
        );
        return false;
      }

      this.logger.error(`Error processing ${username}: ${error.message}`);
      await this.jobManager.updateLogStatus(
        logId,
        'FAILED',
        `Failed to collect profile for ${username}: ${error.message}`,
      );
      return false;
    }
  }
}
