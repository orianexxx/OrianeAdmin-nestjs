import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { ProfileCollectorService } from '../profile/profileCollector.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HandleSchedulerService {
  private readonly logger = new Logger(HandleSchedulerService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly profileCollectorService: ProfileCollectorService,
    private readonly configService: ConfigService,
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

  async reRunSchedule(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Processing unverified/error users',
    );

    const BATCH_SIZE = 500;
    const CONCURRENT_LIMIT = 10;
    const DELAY_MS = 500;
    let start = 0;

    while (true) {
      const { data: usersBatch, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('*')
        .neq('account_status', 'Checked')
        .eq('is_deactivated', false)
        .order('priority', { ascending: false })
        .order('next_check_at', { ascending: true })
        .range(start, start + BATCH_SIZE - 1);

      if (error) {
        this.logger.error(`❌ Failed to fetch users: ${error.message}`);
        return;
      }

      if (!usersBatch || usersBatch.length === 0) {
        this.logger.log('✅ No more users to process.');
        break;
      }

      this.logger.log(`Processing batch of ${usersBatch.length} users...`);

      for (let i = 0; i < usersBatch.length; i += CONCURRENT_LIMIT) {
        const batch = usersBatch.slice(i, i + CONCURRENT_LIMIT);

        await Promise.all(
          batch.map(async (user) => {
            try {
              const result = await this.processSingleUser(user.username);
              this.logger.log(
                `✅ Processed ${user.username}: ${result.message}`,
              );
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

    this.logger.log('✅ Finished processing all pending users.');
  }

  async scheduleHandles(): Promise<void> {
    const now = new Date();
    const BATCH_SIZE = 500;
    const CONCURRENT_LIMIT = 10;
    const DELAY_MS = 500;
    let start = 0;

    while (true) {
      const { data: handlesBatch, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('*')
        .lte('next_check_at', now.toISOString())
        .eq('is_deactivated', false)
        .order('priority', { ascending: false })
        .order('next_check_at', { ascending: true })
        .range(start, start + BATCH_SIZE - 1);

      if (error) {
        this.logger.error('Failed to fetch handles:', error.message);
        return;
      }

      if (!handlesBatch || handlesBatch.length === 0) {
        this.logger.log('No more handles to process.');
        break;
      }

      this.logger.log(`Processing batch of ${handlesBatch.length} handles...`);

      for (let i = 0; i < handlesBatch.length; i += CONCURRENT_LIMIT) {
        const batch = handlesBatch.slice(i, i + CONCURRENT_LIMIT);

        await Promise.all(
          batch.map(async (handle) => {
            try {
              const result = await this.processSingleUser(handle.username);
              this.logger.log(result.message);
            } catch (error) {
              this.logger.error(
                `Error processing ${handle.username}: ${error.message}`,
              );
            }
          }),
        );

        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }

      start += BATCH_SIZE;
    }

    this.logger.log(`All handles processed successfully.`);
  }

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

  async refreshAllHandles(
    batchSize = 500,
    concurrentLimit = 10,
    delayMs = 500,
  ): Promise<void> {
    let start = 0;
    while (true) {
      const { data: handlesBatch, error } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('is_deactivated', false)
        .range(start, start + batchSize - 1);

      if (error) {
        this.logger.error('Failed to fetch handles:', error.message);
        return;
      }

      if (!handlesBatch || handlesBatch.length === 0) {
        this.logger.log('No more handles to process.');
        break;
      }

      this.logger.log(`Processing batch of ${handlesBatch.length} handles...`);

      for (let i = 0; i < handlesBatch.length; i += concurrentLimit) {
        const batch = handlesBatch.slice(i, i + concurrentLimit);

        await Promise.all(
          batch.map(async (handle) => {
            try {
              const result = await this.processSingleUser(handle.username);
              this.logger.log(result.message);
            } catch (error) {
              this.logger.error(
                `Error processing ${handle.username}: ${error.message}`,
              );
            }
          }),
        );

        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      start += batchSize;
    }

    this.logger.log('All handles processed successfully.');
  }

  async refreshAllHandlesProgress(): Promise<{
    total: number;
    dispatched: number;
    success: boolean;
    message: string;
  }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const limit = 1000;
      let offset = 0;
      let totalUsernames = 0;
      let dispatchedUsernames = 0;

      while (true) {
        const { data: users, error } = await this.supabase
          .getClient()
          .from('oriane_users')
          .select('username')
          .eq('is_deactivated', false)
          .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`)
          .range(offset, offset + limit - 1);

        if (error) {
          throw new HttpException(
            'Failed to fetch users',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        if (!users || users.length === 0) {
          break;
        }

        const usernames = users.map((u) => u.username).filter(Boolean);
        totalUsernames += usernames.length;

        const batchSize = 10;
        for (let i = 0; i < usernames.length; i += batchSize) {
          const batch = usernames.slice(i, i + batchSize);
          const results = await Promise.all(
            batch.map(async (username) => {
              try {
                await this.processSingleUser(username);
                return true;
              } catch (err) {
                this.logger.error(
                  `Failed to process handle ${username}: ${err.message}`,
                );
                return false;
              }
            }),
          );
          dispatchedUsernames += results.filter(
            (processed) => processed,
          ).length;
        }

        offset += limit;
      }

      const success = totalUsernames > 0 && dispatchedUsernames > 0;
      return {
        total: totalUsernames,
        dispatched: dispatchedUsernames,
        success,
        message: success
          ? `Successfully processed ${dispatchedUsernames} out of ${totalUsernames} handles`
          : 'No handles were found to process or failed to process any handles',
      };
    } catch (error) {
      this.logger.error(`Error refreshing handles progress: ${error.message}`);
      throw new HttpException(
        'Failed to refresh handles progress',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
