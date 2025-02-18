import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { ProfileCollectorService } from '../profile/profileCollector.service';
import { retry } from '../../utils';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class HandleSchedulerService {
  private readonly logger = new Logger(HandleSchedulerService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}
  private getNextMonthStart(): string {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString();
  }
  //private calculateNextCheckAt(checkFrequency: number): string {
  //const now = new Date();
  //const nextCheckDate = new Date(now.getTime() + checkFrequency * 60 * 1000);
  //return nextCheckDate.toISOString();
  //}

  @Cron(CronExpression.EVERY_10_SECONDS)
  async scheduleNewProfiles(): Promise<void> {
    this.logger.log('🔄 Checking for new profiles to collect...');

    const { data: newUsers, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('id, username, is_creator, environment')
      .is('last_checked', null)
      .is('last_cursor', null);

    if (error) {
      this.logger.error(`❌ Error fetching new profiles: ${error.message}`);
      return;
    }

    if (!newUsers || newUsers.length === 0) {
      this.logger.log('✅ No new profiles found.');
      return;
    }

    this.logger.log(`🔍 Found ${newUsers.length} new profiles. Scheduling...`);

    for (const user of newUsers) {
      setTimeout(
        async () => {
          try {
            const success = await this.profileCollectorService.collectProfile(
              user.username,
              user.is_creator,
              user.environment,
            );

            if (success) {
              await this.supabase
                .getClient()
                .from('oriane_users')
                .update({
                  last_checked: new Date().toISOString(),
                })
                .eq('id', user.id);
              this.logger.log(`✅ Profile collected for ${user.username}`);
            } else {
              this.logger.warn(
                `⚠️ Failed to collect profile for ${user.username}`,
              );
            }
          } catch (err) {
            this.logger.error(
              `❌ Error processing ${user.username}: ${err.message}`,
            );
          }
        },
        Math.random() * 5 * 60 * 1000,
      );
    }
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async scheduleHandles(): Promise<void> {
    const now = new Date();

    const { data: handlesDueForCheck, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .lte('next_check_at', now.toISOString())
      .eq('is_deactivated', false)
      .order('priority', { ascending: false })
      .order('next_check_at', { ascending: true })
      .limit(100);

    if (error) {
      this.logger.error('Failed to fetch handles:', error.message);
      return;
    }

    if (!handlesDueForCheck || handlesDueForCheck.length === 0) {
      this.logger.log('No handles due for processing at this time.');
      return;
    }

    for (const handle of handlesDueForCheck) {
      if (handle.is_creator === undefined || handle.is_creator === null) {
        this.logger.warn(
          `Skipping handle ${handle.username} due to missing is_creator flag.`,
        );
        continue;
      }

      try {
        const profile = await retry(() =>
          this.profileCollectorService.collectProfile(
            handle.username,
            handle.is_creator,
            handle.environment,
          ),
        );

        if (!profile) {
          await this.supabase
            .getClient()
            .from('oriane_users')
            .update({
              account_status: 'Error',
              state_error: true,
              error_message: `Failed to scrape this profile. ${handle.username} does not exist in Instagram database.`,
            })
            .eq('id', handle.id);

          this.logger.warn(
            `Failed to scrape profile for handle ${handle.username}
            ${handle.username} does not exist in Instagram database.`,
          );
          continue;
        }

        // const nextCheckAt = this.calculateNextCheckAt(handle.check_frequency);

        const { error: updateError } = await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            last_checked: now.toISOString(),
            next_check_at: this.getNextMonthStart(),
            account_status: 'Checked',
            state_error: false,
            error_message: '',
          })
          .eq('id', handle.id);

        if (updateError) {
          this.logger.error(
            `Failed to update handle ${handle.username}: ${updateError.message}`,
          );
        }
      } catch (err) {
        await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            account_status: 'Error',
            state_error: true,
            error_message: err.message || 'Unknown error occurred',
          })
          .eq('id', handle.id);

        this.logger.error(
          `Error processing handle ${handle.username}: ${err.message}`,
        );
      }
    }

    this.logger.log(
      `Processed ${handlesDueForCheck.length} handles successfully.`,
    );
  }

  @Cron('0 0 1 * *')
  handleCron() {
    this.logger.log(
      'Executing scheduleHandles() - Running on the 1st of each month at 00:00 UTC',
    );
    this.scheduleHandles();
  }

  async processSingleUser(
    username: string,
  ): Promise<{ success: boolean; message: string }> {
    const { data: user, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();

    if (error || !user) {
      return {
        success: false,
        message: `User with username ${username} not found.`,
      };
    }

    try {
      const profile = await this.profileCollectorService.collectProfile(
        user.username,
        user.is_creator,
        user.environment,
      );

      if (!profile) {
        await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            account_status: 'Error',
            state_error: true,
            error_message: `Failed to scrape this profile. ${username} does not exist in Instagram database.`,
          })
          .eq('id', user.id);

        return {
          success: false,
          message: `Failed to scrape this profile.
          ${username} does not exist in Instagram database.`,
        };
      }

      const now = new Date();
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const { error: updateError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .update({
          last_checked: new Date().toISOString(),
          next_check_at: nextMonth.toISOString(),
          account_status: 'Checked',
          state_error: false,
          error_message: '',
        })
        .eq('id', user.id);

      if (updateError) {
        return {
          success: false,
          message: `Failed to update user status for ${username}.`,
        };
      }

      return {
        success: true,
        message: `Profile for ${username} successfully scraped and updated.`,
      };
    } catch (err) {
      await this.supabase
        .getClient()
        .from('oriane_users')
        .update({
          account_status: 'Error',
          state_error: true,
          error_message: err.message,
        })
        .eq('id', user.id);

      return {
        success: false,
        message: `Error processing ${username}: ${err.message}`,
      };
    }
  }
}
