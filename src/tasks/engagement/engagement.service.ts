import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from 'src/database/supabase.service';

@Injectable()
export class EngagementService {
  private readonly logger = new Logger(EngagementService.name);

  constructor(private readonly supabase: SupabaseService) {}

  async getEngagementRateThreshold(environment: string) {
    const { data, error } = await this.supabase
      .getClient()
      .from('settings')
      .select('value')
      .eq('key', 'engagement_rate_threshold')
      .eq('environment', environment)
      .single();

    if (error) {
      this.logger.error('Error fetching engagement rate thresholds:', error);
      throw new HttpException(
        'Unable to fetch engagement rate thresholds.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data?.value || { low: 1, medium: 3, high: 5 };
  }

  async calculateEngagementRate(
    mediaCount: number,
    averageLikes: number,
    averageComments: number,
    followerCount: number,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    environment: string,
  ): Promise<number> {
    const totalEngagements = mediaCount * (averageLikes + averageComments);
    const rate = (totalEngagements / followerCount) * 100;

    return rate;
  }

  async calculateEngagementMetrics(
    profile: {
      media_count: number;
      average_likes: number;
      average_comments: number;
      follower_count: number;
    },
    environment: string,
  ) {
    const engagementRate = await this.calculateEngagementRate(
      profile.media_count,
      profile.average_likes,
      profile.average_comments,
      profile.follower_count,
      environment,
    );

    return {
      engagementRate, // Now returns a numeric value
      averageLikes: profile.average_likes || 0,
      averageComments: profile.average_comments || 0,
    };
  }
}
