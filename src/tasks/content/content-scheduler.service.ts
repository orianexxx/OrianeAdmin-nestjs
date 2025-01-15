import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { ContentCollectorService } from './../collector/contentCollector.service';
import { retry } from '../../utils';

@Injectable()
export class ContentSchedulerService {
  private readonly logger = new Logger(ContentSchedulerService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly contentCollectorService: ContentCollectorService,
  ) {}

  async scheduleContentCollection(): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const now = new Date();

    const { data: usersWithMedia, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('id, username, is_creator, environment')
      .eq('is_creator', true);

    if (error) {
      this.logger.error(
        'Failed to fetch users for content collection:',
        error.message,
      );
      return;
    }

    if (!usersWithMedia || usersWithMedia.length === 0) {
      this.logger.log('No creators found for content collection at this time.');
      return;
    }

    for (const user of usersWithMedia) {
      try {
        await retry(() =>
          this.contentCollectorService.collectUserContent(user.username),
        );

        this.logger.log(
          `Successfully collected content for user: ${user.username}`,
        );
      } catch (err) {
        this.logger.error(
          `Error collecting content for user: ${user.username}`,
          err.message,
        );
      }
    }
  }
}
