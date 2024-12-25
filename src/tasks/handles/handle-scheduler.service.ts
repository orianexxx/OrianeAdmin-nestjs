import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from 'src/database/supabase.service';
import { ProfileCollectorService } from '../profile/profileCollector.service';
import { Cron } from '@nestjs/schedule';
import { retry } from 'src/utils';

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

  @Cron('0 0 1 * *')
  async scheduleHandles(): Promise<void> {
    const nextCheckAt = this.getNextMonthStart();

    const { error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update({ next_check_at: nextCheckAt })
      .neq('is_deactivated', true);

    if (error) {
      this.logger.error(
        `Error updating next_check_at for all users: ${error.message}`,
      );
    } else {
      this.logger.log(
        `Updated next_check_at to ${nextCheckAt} for all active users.`,
      );
    }
  }

  async run(): Promise<void> {
    this.logger.log('Running HandleScheduler manually...');
    await this.processHandles();
  }

  private async processHandles(): Promise<void> {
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
            })
            .eq('id', handle.id);

          this.logger.warn(
            `Failed to scrape profile for handle ${handle.username}.`,
          );
          continue;
        }

        const nextCheckAt = this.getNextMonthStart();

        const { error: updateError } = await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            last_checked: now.toISOString(),
            next_check_at: nextCheckAt,
            account_status: 'Checked',
            state_error: false,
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

  private calculateNextCheckAt(checkFrequency: number): string {
    const now = new Date();
    const nextCheckDate = new Date(now.getTime() + checkFrequency * 60 * 1000);
    return nextCheckDate.toISOString();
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
          })
          .eq('id', user.id);

        return {
          success: false,
          message: `Failed to scrape profile for ${username}.`,
        };
      }

      const nextCheckAt = this.calculateNextCheckAt(user.check_frequency);
      const { error: updateError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .update({
          last_checked: new Date().toISOString(),
          account_status: 'Checked',
          state_error: false,
          next_check_at: nextCheckAt,
        })
        .eq('id', user.id)
        .select();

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
        })
        .eq('id', user.id)
        .select();

      return {
        success: false,
        message: `Error processing ${username}: ${err.message}`,
      };
    }
  }
}
