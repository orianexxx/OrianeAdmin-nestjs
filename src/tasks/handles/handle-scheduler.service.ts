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
        await retry(() =>
          this.profileCollectorService.collectProfile(
            handle.username,
            handle.is_creator,
            handle.environment,
          ),
        );

        const nextCheckAt = this.getNextMonthStart();

        // Actualiza el estado a "checked"
        const { error: updateError } = await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            last_checked: now.toISOString(),
            next_check_at: nextCheckAt,
            account_status: 'checked',
          })
          .eq('id', handle.id);

        if (updateError) {
          this.logger.error(
            `Failed to update handle ${handle.username}: ${updateError.message}`,
          );
        }
      } catch (err) {
        // Actualiza el estado a "error" si falla
        await this.supabase
          .getClient()
          .from('oriane_users')
          .update({ account_status: 'error' })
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
        message: `User with username ${username} not found: ${error?.message}`,
      };
    }

    try {
      await retry(() =>
        this.profileCollectorService.collectProfile(
          user.username,
          user.is_creator,
          user.environment,
        ),
      );

      const nextCheckAt = this.getNextMonthStart();

      const { error: updateError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .update({
          last_checked: new Date().toISOString(),
          next_check_at: nextCheckAt,
          account_status: 'checked',
        })
        .eq('id', user.id);

      if (updateError) {
        throw new Error(
          `Failed to update user ${username}: ${updateError.message}`,
        );
      }

      return {
        success: true,
        message: `User ${username} processed successfully.`,
      };
    } catch (err) {
      // Actualiza el estado de error
      await this.supabase
        .getClient()
        .from('oriane_users')
        .update({ account_status: 'error' })
        .eq('id', user.id);

      return {
        success: false,
        message: `Error processing user ${username}: ${err.message}`,
      };
    }
  }
}
