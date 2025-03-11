import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import { ContentCollectorService } from '../../../tasks/collector/contentCollector.service';
import { ContentSchedulerService } from '../../../tasks/content/content-scheduler.service';

@Injectable()
export class WatchedContentService {
  private readonly logger = new Logger(WatchedContentService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly contentCollector: ContentCollectorService,
    private readonly contentScheduler: ContentSchedulerService,
  ) {}

  async getAllWatchedContent(offset: number, limit: number, search?: string) {
    let watchedQuery = this.supabase
      .getClient()
      .from('watched_content')
      .select(
        'id, username, coauthor_producers, updated_at, status, caption, code, is_monitorized, thumbnail_url, caption, created_at, ig_play_count, monitorized_by, reshare_count, comment_count, like_count',
        { count: 'estimated' },
      )
      .order('created_at', { ascending: false });

    if (search) {
      watchedQuery = watchedQuery.ilike('username', `%${search}%`);
    }

    const { count: watchedCount, error: countError } = await watchedQuery;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (offset >= watchedCount) {
      return { data: [], total: watchedCount };
    }

    watchedQuery = watchedQuery.range(
      offset,
      Math.min(offset + limit - 1, watchedCount - 1),
    );

    const { data: watchedData, error } = await watchedQuery;
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    let protectedQuery = this.supabase
      .getClient()
      .from('protected_content')
      .select(
        'id, username, coauthor_producers, caption, updated_at, status, code, is_watched, thumbnail_url, created_at, ig_play_count, protected_by, reshare_count, comment_count, like_count',
        { count: 'exact' },
      )
      .eq('is_watched', true)
      .order('created_at', { ascending: false });

    const { count: protectedCount, error: protectedCountError } =
      await protectedQuery;
    if (protectedCountError) {
      throw new HttpException(
        protectedCountError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    protectedQuery = protectedQuery.range(
      offset,
      Math.min(offset + limit - 1, watchedCount - 1),
    );

    const { data: protectedData, error: watchedError } = await protectedQuery;
    if (watchedError) {
      throw new HttpException(
        watchedError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const combinedData = [...watchedData, ...protectedData];

    return {
      data: combinedData,
      total: (watchedCount ?? 0) + (protectedCount ?? 0),
    };
  }

  async updateWatchedContentById(id: string, content: any): Promise<any> {
    const supabase = this.supabase.getClient();
    const { data, error } = await supabase
      .from('watched_content')
      .update(content)
      .eq('id', id)
      .single();

    if (error) {
      throw new Error(`Error updating watched content: ${error.message}`);
    }

    return data;
  }
  async getWatchedContent(username: string): Promise<any> {
    this.logger.log(`🔍 Fetching watched content for ${username}`);

    const { data: user, error: userError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('id')
      .eq('username', username)
      .single();

    if (userError || !user) {
      throw new HttpException(
        `User not found: ${username}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const { data: content, error: contentError } = await this.supabase
      .getClient()
      .from('watched_content')
      .select('*')
      .eq('user_id', user.id);

    if (contentError) {
      this.logger.error(`❌ Error fetching content: ${contentError.message}`);
      throw new HttpException(
        'Error retrieving watched content',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return content;
  }

  async triggerContentCollection(username: string): Promise<void> {
    this.logger.log(
      `🚀 Manually triggering content collection for ${username}`,
    );

    const { data: user, error } = await this.supabase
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

  async triggerScheduler(): Promise<void> {
    this.logger.log(`📅 Manually triggering scheduled content collection`);

    await this.contentScheduler.fetchWeeklyReels();
    await this.contentScheduler.fetchReelsForReactivatedUsers();
    await this.contentScheduler.fetchReelsForNewWatchedUsers();
  }
}
