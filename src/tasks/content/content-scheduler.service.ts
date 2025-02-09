/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SupabaseService } from '../../database/supabase.service';
import { ContentCollectorService } from '../collector/contentCollector.service';

@Injectable()
export class ContentSchedulerService {
  private readonly logger = new Logger(ContentSchedulerService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly contentCollector: ContentCollectorService,
  ) {}

  @Cron('0 1 * * 1')
  async fetchWeeklyReels(): Promise<void> {
    this.logger.log('🔄 Running scheduled task: Fetch weekly reels');

    // Obtener usuarios watched que no estén desactivados
    const { data: users, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('username')
      .eq('is_watched', true)
      .eq('is_deactivated', false);

    if (error) {
      this.logger.error(`❌ Error fetching watched users: ${error.message}`);
      return;
    }

    for (const user of users) {
      await this.contentCollector.collectReels(user.username);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async fetchReelsForReactivatedUsers(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Fetch reels for reactivated users',
    );

    // Buscar usuarios que han sido reactivados
    const { data: reactivatedUsers, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('username, last_checked')
      .eq('is_watched', true)
      .eq('is_deactivated', false);

    if (error) {
      this.logger.error(
        `❌ Error fetching reactivated users: ${error.message}`,
      );
      return;
    }

    for (const user of reactivatedUsers) {
      // Calcular la fecha de inicio (última vez que fue desactivado o hace 6 meses máx)
      const deactivationDate = new Date(user.last_checked);
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const fetchFromDate =
        deactivationDate > sixMonthsAgo ? deactivationDate : sixMonthsAgo;

      await this.contentCollector.collectReels(user.username);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async fetchReelsForNewWatchedUsers(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Fetch reels for new watched users',
    );

    // Buscar usuarios que son nuevos watched y no se han procesado antes
    const { data: newWatchedUsers, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('username')
      .eq('is_watched', true)
      .is('last_checked', null); // Nunca se ha chequeado antes

    if (error) {
      this.logger.error(
        `❌ Error fetching new watched users: ${error.message}`,
      );
      return;
    }

    for (const user of newWatchedUsers) {
      await this.contentCollector.collectReels(user.username);
      await this.supabase
        .getClient()
        .from('oriane_users')
        .update({ last_checked: new Date().toISOString() })
        .eq('username', user.username);
    }
  }
}
