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

  async getCombinedContent(
    page: number,
    limit: number,
    search?: string,
  ): Promise<{ data: any[]; totalCount: number; totalPages: number }> {
    const supabase = this.supabase.getClient();
    const start = (page - 1) * limit;
    const end = start + limit - 1;

    let query = supabase
      .from('watched_content')
      .select(
        'id, media_id, username, code, is_monitorized, thumbnail_url, caption, ig_play_count, monitorized_by, created_at',
        { count: 'estimated' }, // 🔹 Usa 'estimated' en lugar de 'exact'
      )
      .range(start, end)
      .order('created_at', { ascending: false });

    if (search && search.trim() !== '') {
      query = query.ilike('username', `%${search}%`);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Error fetching combined content: ${error.message}`);
    }

    // 🔹 Consulta separada para contar registros
    const { count, error: countError } = await supabase
      .from('watched_content')
      .select('*', { count: 'estimated', head: true });

    if (countError) {
      throw new Error(`Error counting content: ${countError.message}`);
    }

    const totalCount = count || 0;
    const totalPages = totalCount ? Math.ceil(totalCount / limit) : 0;

    return { data: data || [], totalCount, totalPages };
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
