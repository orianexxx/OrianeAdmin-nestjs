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

  @Cron('0 * * * *')
  async scheduleHandles(): Promise<void> {
    await this.processHandles();
  }

  async run(): Promise<void> {
    this.logger.log('Running HandleScheduler manually...');
    await this.processHandles();
  }

  private async processHandles(): Promise<void> {
    const now = new Date();

    const { data: handlesDueForCheck, error } = await this.supabase
      .getClient()
      .from('handles')
      .select('*')
      .lte('next_check_at', now.toISOString())
      .order('priority', { ascending: false })
      .order('next_check_at', { ascending: true })
      .limit(100);

    if (error) {
      this.logger.error('Failed to fetch handles:', error.message);
      return;
    }

    for (const handle of handlesDueForCheck) {
      await retry(() =>
        this.profileCollectorService.collectProfile(
          handle.username,
          handle.is_protected,
          handle.environment,
        ),
      );

      const { error: updateError } = await this.supabase
        .getClient()
        .from('handles')
        .update({
          last_checked: now.toISOString(),
          next_check_at: new Date(
            now.getTime() + handle.check_frequency * 60 * 60 * 1000,
          ).toISOString(),
        })
        .eq('id', handle.id);

      if (updateError) {
        this.logger.error(
          `Failed to update handle ${handle.username}: ${updateError.message}`,
        );
      }
    }

    this.logger.log(
      `Processed ${handlesDueForCheck.length} handles successfully`,
    );
  }
}
