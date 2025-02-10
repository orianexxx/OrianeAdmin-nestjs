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

  async getAllWatchedContent(): Promise<any[]> {
    const supabase = this.supabase.getClient();
    const { data, error } = await supabase.from('watched_content').select('*');

    if (error) {
      throw new Error(`Error fetching all watched content: ${error.message}`);
    }

    return data;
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

    // Validar que el usuario exista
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

    // Obtener contenido visto asociado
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

    // Validar usuario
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
