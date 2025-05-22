// src/modules/handle-scheduler/handle-scheduler.service.ts (Adjust path as necessary)
import {
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config'; // Kept, though not directly used in these methods
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  LessThanOrEqual,
  Not,
  FindOptionsWhere,
  MoreThanOrEqual,
} from 'typeorm';
import { OrianeUser, AccountStatus } from '../../entities/oriane-user.entity'; // Adjust path
import { ProfileCollectorService } from '../profile/profileCollector.service'; // Adjust path

// Constants from original service
const HANDLE_PROCESSING_BATCH_SIZE = 500;
const HANDLE_PROCESSING_CONCURRENT_LIMIT = 10;
const HANDLE_PROCESSING_DELAY_MS = 500;

@Injectable()
export class HandleSchedulerService {
  private readonly logger = new Logger(HandleSchedulerService.name);

  constructor(
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
    private readonly profileCollectorService: ProfileCollectorService,
    private readonly configService: ConfigService, // Keep for now, can be removed if not used elsewhere
  ) {
    this.logger.log('HandleSchedulerService instantiated.');
  }

  private getNextMonthStart(): Date {
    const now = new Date();
    // Sets to the first day of the next month at 00:00:00.000 local time
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }

  /**
   * Processes users whose account_status is not 'Checked' and are not deactivated.
   */
  async reRunSchedule(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Processing unverified/error OrianeUsers',
    );
    let offset = 0;
    let continueFetching = true;

    while (continueFetching) {
      let usersBatch: OrianeUser[];
      try {
        usersBatch = await this.orianeUserRepository.find({
          where: {
            accountStatus: Not('Checked' as AccountStatus), // Filter out 'Checked' users
            isDeactivated: false,
          },
          order: { priority: 'DESC', nextCheckAt: 'ASC' }, // Original order
          skip: offset,
          take: HANDLE_PROCESSING_BATCH_SIZE,
        });
      } catch (error: any) {
        this.logger.error(
          `❌ Failed to fetch users for reRunSchedule (offset ${offset}): ${error.message}`,
          error.stack,
        );
        // Decide if one DB error should stop the whole scheduler run
        throw new InternalServerErrorException(
          'Failed to fetch users batch for re-run.',
        );
      }

      if (!usersBatch || usersBatch.length === 0) {
        this.logger.log('✅ No more users to process in reRunSchedule.');
        continueFetching = false;
        break;
      }

      this.logger.log(
        `reRunSchedule: Processing batch of ${usersBatch.length} users (offset ${offset})...`,
      );

      for (
        let i = 0;
        i < usersBatch.length;
        i += HANDLE_PROCESSING_CONCURRENT_LIMIT
      ) {
        const concurrentBatch = usersBatch.slice(
          i,
          i + HANDLE_PROCESSING_CONCURRENT_LIMIT,
        );
        const processingPromises = concurrentBatch.map(async (user) => {
          try {
            // processSingleUser expects username, but we have the user object which includes 'id' (PK)
            const result = await this.processSingleUser(user.username);
            this.logger.log(
              `✅ Processed (reRun) ${user.username}: ${result.message}`,
            );
          } catch (error: any) {
            // processSingleUser throws HttpExceptions on failure
            this.logger.error(
              `❌ Error processing (reRun) ${user.username}: ${error.message}`,
              error.stack,
            );
          }
        });
        await Promise.allSettled(processingPromises); // Wait for the concurrent batch
        if (HANDLE_PROCESSING_DELAY_MS > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, HANDLE_PROCESSING_DELAY_MS),
          );
        }
      }
      offset += HANDLE_PROCESSING_BATCH_SIZE;
    }
    this.logger.log('✅ Finished reRunSchedule processing all pending users.');
  }

  /**
   * Processes users whose next_check_at is due and are not deactivated.
   */
  async scheduleHandles(): Promise<void> {
    this.logger.log(
      '🔄 Running scheduled task: Processing OrianeUsers due for check',
    );
    const now = new Date();
    let offset = 0;
    let continueFetching = true;

    while (continueFetching) {
      let handlesBatch: OrianeUser[];
      try {
        handlesBatch = await this.orianeUserRepository.find({
          where: {
            nextCheckAt: LessThanOrEqual(now), // Users whose nextCheckAt is now or in the past
            isDeactivated: false,
          },
          order: { priority: 'DESC', nextCheckAt: 'ASC' },
          skip: offset,
          take: HANDLE_PROCESSING_BATCH_SIZE,
        });
      } catch (error: any) {
        this.logger.error(
          `Failed to fetch handles for schedule (offset ${offset}): ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          'Failed to fetch handles batch for schedule.',
        );
      }

      if (!handlesBatch || handlesBatch.length === 0) {
        this.logger.log('✅ No more handles to process in scheduleHandles.');
        continueFetching = false;
        break;
      }

      this.logger.log(
        `scheduleHandles: Processing batch of ${handlesBatch.length} handles (offset ${offset})...`,
      );

      for (
        let i = 0;
        i < handlesBatch.length;
        i += HANDLE_PROCESSING_CONCURRENT_LIMIT
      ) {
        const concurrentBatch = handlesBatch.slice(
          i,
          i + HANDLE_PROCESSING_CONCURRENT_LIMIT,
        );
        const processingPromises = concurrentBatch.map(async (handle) => {
          try {
            const result = await this.processSingleUser(handle.username);
            this.logger.log(
              `✅ Processed (scheduled) ${handle.username}: ${result.message}`,
            );
          } catch (error: any) {
            this.logger.error(
              `❌ Error processing (scheduled) ${handle.username}: ${error.message}`,
              error.stack,
            );
          }
        });
        await Promise.allSettled(processingPromises);
        if (HANDLE_PROCESSING_DELAY_MS > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, HANDLE_PROCESSING_DELAY_MS),
          );
        }
      }
      offset += HANDLE_PROCESSING_BATCH_SIZE;
    }
    this.logger.log('✅ Finished scheduleHandles processing.');
  }

  /**
   * This method is intended to be called by a Cron job.
   */
  handleCron() {
    this.logger.log('Cron triggered: Executing scheduleHandles()');
    this.scheduleHandles().catch((error) => {
      this.logger.error(
        `Unhandled error during cron execution of scheduleHandles: ${error.message}`,
        error.stack,
      );
    });
  }

  /**
   * Processes a single user: fetches profile, updates status and timestamps.
   * Assumes OrianeUser entity has an 'id' (PK) and 'username' (unique).
   */
  async processSingleUser(
    username: string,
  ): Promise<{ success: boolean; message: string }> {
    const user = await this.orianeUserRepository.findOneBy({ username });

    if (!user) {
      // This case should ideally not be hit if username comes from a DB query that just found it.
      // But if called directly with a non-existent username:
      this.logger.warn(
        `User with username ${username} not found during processSingleUser.`,
      );
      throw new NotFoundException(`User with username ${username} not found.`);
    }

    // Prepare update payload
    const updatePayload: Partial<OrianeUser> = {};

    try {
      // Assuming profileCollectorService.collectProfile might throw an error on failure
      const profile = await this.profileCollectorService.collectProfile(
        user.username,
      );

      if (!profile) {
        // If collectProfile returns null/undefined for "not found on platform"
        updatePayload.accountStatus = 'Error' as AccountStatus;
        updatePayload.stateError = true;
        updatePayload.errorMessage = `Profile for ${username} not found on external platform.`;
        await this.orianeUserRepository.update({ id: user.id }, updatePayload); // Update by PK 'id'
        this.logger.warn(updatePayload.errorMessage);
        return { success: false, message: updatePayload.errorMessage };
      }

      // Profile collected successfully
      updatePayload.lastChecked = new Date();
      updatePayload.nextCheckAt = this.getNextMonthStart(); // Or use calculateNextCheckAt(user.checkFrequency)
      updatePayload.accountStatus = 'Checked' as AccountStatus;
      updatePayload.stateError = false;
      updatePayload.errorMessage = null; // Clear previous error

      await this.orianeUserRepository.update({ id: user.id }, updatePayload); // Update by PK 'id'
      return {
        success: true,
        message: `Profile for ${username} successfully scraped and user status updated.`,
      };
    } catch (err: any) {
      this.logger.error(
        `Error processing profile for ${username}: ${err.message}`,
        err.stack,
      );
      updatePayload.accountStatus = 'Error' as AccountStatus;
      updatePayload.stateError = true;
      updatePayload.errorMessage = err.message.substring(0, 2048); // Truncate if message is too long for DB field

      try {
        await this.orianeUserRepository.update({ id: user.id }, updatePayload); // Update by PK 'id'
      } catch (dbUpdateError: any) {
        this.logger.error(
          `Failed to update error state for user ${username} after processing error: ${dbUpdateError.message}`,
          dbUpdateError.stack,
        );
      }
      // Re-throw the original processing error so the calling batch knows this one failed
      throw new InternalServerErrorException(
        `Error processing ${username}: ${err.message}`,
      );
    }
  }

  /**
   * Refreshes all non-deactivated handles by processing them.
   */
  async refreshAllHandles(
    batchSize = HANDLE_PROCESSING_BATCH_SIZE, // Allow overriding defaults
    concurrentLimit = HANDLE_PROCESSING_CONCURRENT_LIMIT,
    delayMs = HANDLE_PROCESSING_DELAY_MS,
  ): Promise<void> {
    this.logger.log('🔄 Running task: Refresh all non-deactivated handles');
    let offset = 0;
    let continueFetching = true;

    while (continueFetching) {
      let handlesBatch: OrianeUser[];
      try {
        handlesBatch = await this.orianeUserRepository.find({
          select: ['username', 'id', 'environment'], // Fetch fields needed by processSingleUser
          where: { isDeactivated: false },
          order: { username: 'ASC' }, // Consistent order
          skip: offset,
          take: batchSize,
        });
      } catch (error: any) {
        this.logger.error(
          `Failed to fetch handles for refreshAll (offset ${offset}): ${error.message}`,
          error.stack,
        );
        throw new InternalServerErrorException(
          'Failed to fetch handles batch for refresh.',
        );
      }

      if (!handlesBatch || handlesBatch.length === 0) {
        this.logger.log('✅ No more handles to process in refreshAllHandles.');
        continueFetching = false;
        break;
      }

      this.logger.log(
        `refreshAllHandles: Processing batch of ${handlesBatch.length} handles (offset ${offset})...`,
      );

      for (let i = 0; i < handlesBatch.length; i += concurrentLimit) {
        const concurrentBatch = handlesBatch.slice(i, i + concurrentLimit);
        const processingPromises = concurrentBatch.map(async (handle) => {
          try {
            // processSingleUser uses username, but we fetched the full 'handle' (OrianeUser object)
            const result = await this.processSingleUser(handle.username);
            this.logger.log(
              `✅ Processed (refreshAll) ${handle.username}: ${result.message}`,
            );
          } catch (error: any) {
            this.logger.error(
              `❌ Error processing (refreshAll) ${handle.username}: ${error.message}`,
              error.stack,
            );
          }
        });
        await Promise.allSettled(processingPromises);
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      offset += batchSize;
    }
    this.logger.log('✅ Finished refreshAllHandles processing.');
  }

  /**
   * Gets the progress for refreshing all handles.
   * This logic is similar to AcquisitionService.getAcquisitionProgress
   * but filters might be different (e.g., not 'is_watched', just 'is_deactivated = false').
   */
  async refreshAllHandlesProgress(): Promise<{
    total: number; // Total non-deactivated users
    checked_today: number; // Users whose last_checked is today
    progress: number; // Percentage
  }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const commonConditions: FindOptionsWhere<OrianeUser> = {
      isDeactivated: false,
      // Removed: accountStatus: Not('error' as AccountStatus) // Original had this, but might be too restrictive
    };

    try {
      const total = await this.orianeUserRepository.count({
        where: commonConditions,
      });
      const checked_today = await this.orianeUserRepository.count({
        where: {
          ...commonConditions,
          lastChecked: MoreThanOrEqual(todayStart),
        },
      });
      const progress =
        total > 0 ? parseFloat(((checked_today / total) * 100).toFixed(2)) : 0;
      return { total, checked_today: checked_today, progress };
    } catch (error: any) {
      this.logger.error(
        `Error fetching refreshAllHandles progress: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to fetch refreshAllHandles progress.',
      );
    }
  }
}
