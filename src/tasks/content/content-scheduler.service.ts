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

    const BATCH_SIZE = 500;
    const CONCURRENT_LIMIT = 10;
    const DELAY_MS = 500;
    let start = 0;

    while (true) {
      const { data: users, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('is_watched', true)
        .eq('is_deactivated', false)
        .range(start, start + BATCH_SIZE - 1);

      if (error) {
        this.logger.error(`❌ Error fetching watched users: ${error.message}`);
        return;
      }

      if (!users || users.length === 0) {
        this.logger.log('✅ No more users to process.');
        break;
      }

      this.logger.log(`Processing batch of ${users.length} users...`);

      for (let i = 0; i < users.length; i += CONCURRENT_LIMIT) {
        const batch = users.slice(i, i + CONCURRENT_LIMIT);

        await Promise.all(
          batch.map(async (user) => {
            try {
              await this.contentCollector.collectReels(user.username);
              this.logger.log(`✅ Processed user: ${user.username}`);
            } catch (error) {
              this.logger.error(
                `❌ Error processing ${user.username}: ${error.message}`,
              );
            }
          }),
        );

        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }

      start += BATCH_SIZE;
    }

    this.logger.log('✅ Finished processing all watched users.');
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async fetchReelsForReactivatedUsers(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Fetch reels for reactivated users',
    );

    const BATCH_SIZE = 500;
    const CONCURRENT_LIMIT = 10;
    const DELAY_MS = 500;
    let start = 0;

    while (true) {
      const { data: reactivatedUsers, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username, last_cursor')
        .eq('is_watched', true)
        .eq('is_deactivated', false)
        .range(start, start + BATCH_SIZE - 1);

      if (error) {
        this.logger.error(
          `❌ Error fetching reactivated users: ${error.message}`,
        );
        return;
      }

      if (!reactivatedUsers || reactivatedUsers.length === 0) {
        this.logger.log('✅ No more reactivated users to process.');
        break;
      }

      this.logger.log(
        `Processing batch of ${reactivatedUsers.length} users...`,
      );

      for (let i = 0; i < reactivatedUsers.length; i += CONCURRENT_LIMIT) {
        const batch = reactivatedUsers.slice(i, i + CONCURRENT_LIMIT);

        await Promise.all(
          batch.map(async (user) => {
            try {
              const deactivationDate = new Date(user.last_cursor);
              const sixMonthsAgo = new Date();
              sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

              const fetchFromDate =
                deactivationDate > sixMonthsAgo
                  ? deactivationDate
                  : sixMonthsAgo;

              await this.contentCollector.collectReels(user.username);
              this.logger.log(`✅ Processed user: ${user.username}`);
            } catch (error) {
              this.logger.error(
                `❌ Error processing ${user.username}: ${error.message}`,
              );
            }
          }),
        );

        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }

      start += BATCH_SIZE;
    }

    this.logger.log('✅ Finished processing all reactivated users.');
  }

  @Cron(CronExpression.EVERY_WEEKEND)
  async fetchReelsForNewWatchedUsers(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Fetch reels for new watched users',
    );

    const BATCH_SIZE = 500;
    const CONCURRENT_LIMIT = 10;
    const DELAY_MS = 500;
    let start = 0;

    while (true) {
      const { data: newWatchedUsers, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('is_watched', true)
        .is('first_fetched', null)
        .range(start, start + BATCH_SIZE - 1);

      if (error) {
        this.logger.error(
          `❌ Error fetching new watched users: ${error.message}`,
        );
        return;
      }

      if (!newWatchedUsers || newWatchedUsers.length === 0) {
        this.logger.log('✅ No more new watched users to process.');
        break;
      }

      this.logger.log(`Processing batch of ${newWatchedUsers.length} users...`);

      for (let i = 0; i < newWatchedUsers.length; i += CONCURRENT_LIMIT) {
        const batch = newWatchedUsers.slice(i, i + CONCURRENT_LIMIT);

        await Promise.all(
          batch.map(async (user) => {
            try {
              await this.contentCollector.collectReels(user.username);
              this.logger.log(`✅ Processed user: ${user.username}`);
            } catch (error) {
              this.logger.error(
                `❌ Error fetching reels for ${user.username}: ${error.message}`,
              );
            }
          }),
        );

        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }

      const usernames = newWatchedUsers.map((user) => user.username);
      const { error: updateError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .update({ first_fetched: new Date().toISOString() })
        .in('username', usernames);

      if (updateError) {
        this.logger.error(
          `❌ Error updating first_fetched: ${updateError.message}`,
        );
      }

      start += BATCH_SIZE;
    }

    this.logger.log('✅ Finished processing all new watched users.');
  }
}
