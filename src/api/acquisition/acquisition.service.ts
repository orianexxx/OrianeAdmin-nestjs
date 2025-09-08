import {
  Injectable,
  HttpException,
  Logger,
  InternalServerErrorException,
  NotFoundException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import {
  SQS_CONTENT_SERVICE,
  SQS_INSTAGRAM_CONTENT_SERVICE,
} from '../../aws/aws.module';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { GlobalEvent } from '../../entities/global-events.entity';
import { AwsSqsService } from '../../aws/aws.sqs.service';

@Injectable()
export class AcquisitionService {
  private readonly logger = new Logger(AcquisitionService.name);
  private readonly GLOBAL_EVENT_ID = 1;

  constructor(
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
    @InjectRepository(GlobalEvent)
    private readonly globalEventRepository: Repository<GlobalEvent>,
    @Inject(SQS_CONTENT_SERVICE)
    private readonly awsSqsAcquisitionService: AwsSqsService,
    @Inject(SQS_INSTAGRAM_CONTENT_SERVICE)
    private readonly awsSqsContentService: AwsSqsService,
  ) {}

  async runAcquisition(
    debug = false,
    batchSize = 10, // AWS SQS maximum batch size
  ): Promise<{
    total: number;
    dispatched: number;
    errors: number;
    success: boolean;
    message: string;
  }> {
    const startTime = new Date();
    this.logger.log(`Starting acquisition run at ${startTime.toISOString()}`);
    if (debug) this.logger.debug('Debug mode enabled for acquisition run');
    const limit = 5000; // Increased page size for better performance
    let dispatchedUsernames = 0;
    let errorCount = 0;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (debug)
      this.logger.debug(
        `Acquisition run: Cutoff date = ${today.toISOString()}`,
      );

    const baseQueryConditions = (qb: any) => {
      qb.where('user.isWatched = :isWatched', { isWatched: true })
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.isDeactivated = :isDeactivated', {
                isDeactivated: false,
              })
              .orWhere('user.isDeactivated IS NULL');
          }),
        )
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.stateError = :stateError', { stateError: false })
              .orWhere('user.stateError IS NULL');
          }),
        )
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.lastFetched IS NULL')
              .orWhere('user.lastFetched < :today', { today });
          }),
        );
    };

    let totalUsers = 0;
    try {
      const countQueryBuilder =
        this.orianeUserRepository.createQueryBuilder('user');
      baseQueryConditions(countQueryBuilder);
      totalUsers = await countQueryBuilder.getCount();
      if (debug)
        this.logger.debug(
          `Acquisition run: Total users to process = ${totalUsers}`,
        );
    } catch (countErr: any) {
      this.logger.error(
        `Acquisition run: Count failed: ${countErr.message}`,
        countErr.stack,
      );
      throw new InternalServerErrorException(
        'Failed to count watched users for acquisition.',
      );
    }

    if (totalUsers === 0) {
      this.logger.log('Acquisition run: No users to process.');
      await this.updateLastAcquisitionTimestamp();
      return {
        total: 0,
        dispatched: 0,
        errors: 0,
        success: true,
        message: 'No users needed processing for this global acquisition run.',
      };
    }

    for (let offset = 0; offset < totalUsers; offset += limit) {
      if (debug)
        this.logger.debug(
          `Acquisition run: Fetching users offset=${offset}, limit=${limit}`,
        );
      let usersToDispatch: OrianeUser[];
      try {
        const pageQueryBuilder =
          this.orianeUserRepository.createQueryBuilder('user');
        baseQueryConditions(pageQueryBuilder);
        usersToDispatch = await pageQueryBuilder
          .select(['user.username'])
          .orderBy('user.username', 'ASC')
          .skip(offset)
          .take(limit)
          .getMany();
      } catch (fetchErr: any) {
        this.logger.error(
          `Acquisition run: Fetch failed at offset ${offset}: ${fetchErr.message}`,
          fetchErr.stack,
        );
        errorCount += limit;
        continue;
      }

      if (!usersToDispatch?.length) {
        if (debug)
          this.logger.debug(
            `Acquisition run: No users at offset ${offset}, done paging.`,
          );
        break;
      }
      if (debug)
        this.logger.debug(
          `Acquisition run: Got ${usersToDispatch.length} users for this page.`,
        );

      // Prepare batch messages
      const messages = usersToDispatch
        .filter((user) => user.username)
        .map((user) => ({ username: user.username }));

      if (messages.length === 0) {
        if (debug) this.logger.debug('No valid usernames in this batch');
        continue;
      }

      if (debug)
        this.logger.debug(
          `Acquisition run: Sending batch of ${messages.length} messages to SQS`,
        );

      try {
        const batchResult =
          await this.awsSqsAcquisitionService.sendMessageBatch(
            messages,
            batchSize,
          );

        dispatchedUsernames += batchResult.success;
        errorCount += batchResult.errors;

        if (debug) {
          this.logger.debug(
            `Acquisition run: Batch sent - ${batchResult.success} successful, ${batchResult.errors} failed`,
          );
        }

        // Log failed messages if any
        if (batchResult.failedMessages.length > 0) {
          this.logger.warn(
            `Acquisition run: ${batchResult.failedMessages.length} messages failed to send`,
          );
        }
      } catch (sqsErr: any) {
        this.logger.error(
          `Acquisition run: Failed to send batch SQS messages: ${sqsErr.message || sqsErr}`,
          sqsErr.stack,
        );
        errorCount += messages.length;
      }
    }

    await this.updateLastAcquisitionTimestamp();

    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();
    const success = totalUsers > 0 && dispatchedUsernames > 0;

    const resultMessage = success
      ? `Successfully dispatched ${dispatchedUsernames} out of ${totalUsers} users for content update. Duration: ${duration}ms`
      : `Dispatched ${dispatchedUsernames} out of ${totalUsers} users. Errors: ${errorCount}. Duration: ${duration}ms. Check logs.`;

    this.logger.log(`Acquisition run completed: ${resultMessage}`);

    return {
      total: totalUsers,
      dispatched: dispatchedUsernames,
      errors: errorCount,
      success,
      message: resultMessage,
    };
  }

  async runAcquisitionByUsername(username: string): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      const user = await this.orianeUserRepository.findOneBy({ username });
      if (!user) {
        throw new NotFoundException(`User not found: ${username}`);
      }

      const messagePayload = { username };

      this.logger.log(
        `Sending SQS message for user ${username}:`,
        JSON.stringify(messagePayload, null, 2),
      );

      await this.awsSqsAcquisitionService.sendMessage(messagePayload);

      this.logger.log(
        `Content update SQS message successfully sent for user ${username}`,
      );
      return {
        success: true,
        message: `Content update triggered for ${username}`,
      };
    } catch (error: any) {
      this.logger.error(
        `Error running acquisition for user ${username}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Failed to run acquisition for ${username}`,
      );
    }
  }

  async getAcquisitionProgress(): Promise<{
    total: number;
    fetched: number;
    progress: number;
  }> {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    // Use query builder for complex nullable boolean conditions
    const baseConditions = (qb: any) => {
      qb.where('user.isWatched = :isWatched', { isWatched: true })
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.isDeactivated = :isDeactivated', {
                isDeactivated: false,
              })
              .orWhere('user.isDeactivated IS NULL');
          }),
        )
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.stateError = :stateError', { stateError: false })
              .orWhere('user.stateError IS NULL');
          }),
        );
    };

    try {
      // Use query builder for consistent conditions with runAcquisition
      const totalQuery = this.orianeUserRepository.createQueryBuilder('user');
      baseConditions(totalQuery);
      const total = await totalQuery.getCount();

      const fetchedTodayQuery =
        this.orianeUserRepository.createQueryBuilder('user');
      baseConditions(fetchedTodayQuery);
      fetchedTodayQuery.andWhere('user.lastFetched >= :todayStart', {
        todayStart,
      });
      const fetchedToday = await fetchedTodayQuery.getCount();

      const progress =
        total > 0 ? parseFloat(((fetchedToday / total) * 100).toFixed(2)) : 0;
      return { total, fetched: fetchedToday, progress };
    } catch (error: any) {
      this.logger.error(
        `Error fetching acquisition progress: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to fetch acquisition progress.',
      );
    }
  }

  async getLastAcquisitionTimestamp(): Promise<string | null> {
    try {
      const globalEvent = await this.globalEventRepository.findOneBy({
        id: this.GLOBAL_EVENT_ID,
      });
      if (!globalEvent?.lastAcquisitionAt) {
        this.logger.warn(
          'Last acquisition timestamp not found in global_events or is null.',
        );
        return null;
      }
      return globalEvent.lastAcquisitionAt.toISOString();
    } catch (error: any) {
      this.logger.error(
        `Failed to get last acquisition timestamp: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to get last acquisition timestamp.',
      );
    }
  }

  private async updateLastAcquisitionTimestamp(): Promise<void> {
    try {
      let globalEvent = await this.globalEventRepository.findOneBy({
        id: this.GLOBAL_EVENT_ID,
      });
      const now = new Date();

      if (!globalEvent) {
        this.logger.log(
          `Global event for last_acquisition_at (ID ${this.GLOBAL_EVENT_ID}) not found, creating new one.`,
        );
        globalEvent = this.globalEventRepository.create({
          id: this.GLOBAL_EVENT_ID,
          lastAcquisitionAt: now,
          lastProfileCollectorAt: now,
          lastExtractionAt: now,
        });
      } else {
        globalEvent.lastAcquisitionAt = now;
      }

      await this.globalEventRepository.save(globalEvent);
      this.logger.log(
        `Successfully updated last_acquisition_at timestamp to ${now.toISOString()}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to update last_acquisition_at timestamp: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to update last global acquisition timestamp.',
      );
    }
  }

  /**
   * Creates the message payload for content update SQS messages
   * @param username The username to process
   * @returns Message payload object
   */
  private createContentUpdateMessage(username: string) {
    return {
      username: username,
      timestamp: new Date().toISOString(),
      source: 'acquisition-service',
      action: 'content-update',
    };
  }

  /**
   * Get the current message format for documentation/debugging
   * @returns Example message structure
   */
  getMessageFormat() {
    return {
      description: 'SQS message format for content updates',
      example: this.createContentUpdateMessage('example_username'),
      fields: {
        username: 'string - Instagram username to process',
        timestamp: 'string - ISO timestamp when message was created',
        source: 'string - Service that created the message',
        action: 'string - Type of action to perform',
      },
    };
  }

  async runVideoContentUpdate(videoCode: string): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      const messagePayload = { code: videoCode };

      this.logger.log(
        `Sending SQS message for video code ${videoCode}:`,
        JSON.stringify(messagePayload, null, 2),
      );

      await this.awsSqsContentService.sendMessage(messagePayload);

      this.logger.log(
        `Video content update SQS message successfully sent for code ${videoCode}`,
      );
      return {
        success: true,
        message: `Video content update triggered for code ${videoCode}`,
      };
    } catch (error: any) {
      this.logger.error(
        `Error running video content update for code ${videoCode}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(
        `Failed to run video content update for ${videoCode}`,
      );
    }
  }

  /**
   * Ultra-fast acquisition run that processes all users in memory and sends in large batches
   * This method is optimized for maximum speed by reducing database round trips
   */
  async runAcquisitionFast(
    debug = false,
    batchSize = 10, // AWS SQS maximum batch size
  ): Promise<{
    total: number;
    dispatched: number;
    errors: number;
    success: boolean;
    message: string;
  }> {
    const startTime = new Date();
    this.logger.log(
      `Starting FAST acquisition run at ${startTime.toISOString()}`,
    );
    if (debug) this.logger.debug('Debug mode enabled for fast acquisition run');

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (debug)
      this.logger.debug(
        `Fast acquisition run: Cutoff date = ${today.toISOString()}`,
      );

    const baseQueryConditions = (qb: any) => {
      qb.where('user.isWatched = :isWatched', { isWatched: true })
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.isDeactivated = :isDeactivated', {
                isDeactivated: false,
              })
              .orWhere('user.isDeactivated IS NULL');
          }),
        )
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.stateError = :stateError', { stateError: false })
              .orWhere('user.stateError IS NULL');
          }),
        )
        .andWhere(
          new Brackets((subQb) => {
            subQb
              .where('user.lastFetched IS NULL')
              .orWhere('user.lastFetched < :today', { today });
          }),
        );
    };

    let totalUsers = 0;
    let allUsernames: string[] = [];

    try {
      // Get all usernames in one query (be careful with memory for very large datasets)
      const queryBuilder = this.orianeUserRepository.createQueryBuilder('user');
      baseQueryConditions(queryBuilder);

      const users = await queryBuilder
        .select(['user.username'])
        .orderBy('user.username', 'ASC')
        .getMany();

      allUsernames = users
        .filter((user) => user.username)
        .map((user) => user.username!);
      totalUsers = allUsernames.length;

      if (debug)
        this.logger.debug(
          `Fast acquisition run: Total users to process = ${totalUsers}`,
        );
    } catch (fetchErr: any) {
      this.logger.error(
        `Fast acquisition run: Fetch failed: ${fetchErr.message}`,
        fetchErr.stack,
      );
      throw new InternalServerErrorException(
        'Failed to fetch watched users for fast acquisition.',
      );
    }

    if (totalUsers === 0) {
      this.logger.log('Fast acquisition run: No users to process.');
      await this.updateLastAcquisitionTimestamp();
      return {
        total: 0,
        dispatched: 0,
        errors: 0,
        success: true,
        message: 'No users needed processing for this fast acquisition run.',
      };
    }

    // Prepare all messages at once
    const messages = allUsernames.map((username) => ({ username }));

    if (debug)
      this.logger.debug(
        `Fast acquisition run: Sending ${messages.length} messages in batches of ${batchSize}`,
      );

    let dispatchedUsernames = 0;
    let errorCount = 0;

    try {
      const batchResult = await this.awsSqsAcquisitionService.sendMessageBatch(
        messages,
        batchSize,
      );

      dispatchedUsernames = batchResult.success;
      errorCount = batchResult.errors;

      if (debug) {
        this.logger.debug(
          `Fast acquisition run: Batch send completed - ${batchResult.success} successful, ${batchResult.errors} failed`,
        );
      }

      // Log failed messages if any
      if (batchResult.failedMessages.length > 0) {
        this.logger.warn(
          `Fast acquisition run: ${batchResult.failedMessages.length} messages failed to send`,
        );
      }
    } catch (sqsErr: any) {
      this.logger.error(
        `Fast acquisition run: Failed to send batch SQS messages: ${sqsErr.message || sqsErr}`,
        sqsErr.stack,
      );
      errorCount = messages.length;
    }

    await this.updateLastAcquisitionTimestamp();

    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();
    const success = totalUsers > 0 && dispatchedUsernames > 0;

    const resultMessage = success
      ? `FAST: Successfully dispatched ${dispatchedUsernames} out of ${totalUsers} users for content update. Duration: ${duration}ms`
      : `FAST: Dispatched ${dispatchedUsernames} out of ${totalUsers} users. Errors: ${errorCount}. Duration: ${duration}ms. Check logs.`;

    this.logger.log(`Fast acquisition run completed: ${resultMessage}`);

    return {
      total: totalUsers,
      dispatched: dispatchedUsernames,
      errors: errorCount,
      success,
      message: resultMessage,
    };
  }
}
