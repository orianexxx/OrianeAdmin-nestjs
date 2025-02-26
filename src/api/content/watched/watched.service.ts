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

  async countWatchedContent(): Promise<number> {
    const supabase = this.supabase.getClient();
    const { error, count } = await supabase
      .from('watched_content')
      .select('*', { count: 'exact', head: true });

    if (error) {
      throw new Error(`Error updating watched content: ${error.message}`);
    }

    const totalCount = count;

    return totalCount;
  }
  async getAllWatchedContent(
    limit: number,
    prev?: string,
    next?: string,
    search?: string,
  ): Promise<{
    data: any[];
    nextCursor: string | null;
    prevCursor: string | null;
  }> {
    const safeLimit = Math.max(10, Number(limit) || 25);

    let query = this.supabase
      .getClient()
      .from('watched_content')
      .select(
        'id, username, coauthor_producers, updated_at, status, caption, code, is_monitorized, thumbnail_url, caption, created_at, ig_play_count, monitorized_by, reshare_count, comment_count, like_count',
      )
      .order('created_at', { ascending: false });

    if (search && search.trim() !== '') {
      query = query.ilike('username', `%${search}%`);
    }

    if (prev) {
      query = query.gt('created_at', prev);
    } else if (next) {
      query = query.lt('created_at', next);
    }

    query = query.range(0, safeLimit - 1);

    const { data, error } = await query;

    if (error) {
      throw new HttpException(
        `Failed to list handles: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const isFirstPage = !prev && !next;
    const isLastPage = data.length < safeLimit;
    const prevCursor = isFirstPage
      ? null
      : data.length === 0
        ? null
        : data[0].created_at;
    const nextCursor = isLastPage ? null : data[data.length - 1]?.created_at;

    return {
      data,
      nextCursor,
      prevCursor,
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
