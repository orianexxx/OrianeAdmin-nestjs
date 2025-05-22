// src/modules/acquisition/acquisition.service.ts
import {
  Injectable,
  HttpException, // Keep for direct status code usage if needed
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Brackets,
  MoreThanOrEqual,
  FindOptionsWhere,
} from 'typeorm';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { GlobalEvent } from '../../entities/global-events.entity';

@Injectable()
export class AcquisitionService {
  private readonly logger = new Logger(AcquisitionService.name);
  private readonly GLOBAL_EVENT_ID = 0;

  constructor(
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
    @InjectRepository(GlobalEvent)
    private readonly globalEventRepository: Repository<GlobalEvent>,
    private readonly awsSqsService: AwsSqsService,
  ) {}

  async runAcquisition(debug = false): Promise<{
    total: number;
    dispatched: number;
    errors: number;
    success: boolean;
    message: string;
  }> {
    const limit = 1000;
    let dispatchedUsernames = 0;
    let errorCount = 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (debug)
      this.logger.debug(
        `Acquisition run: Cutoff date = ${today.toISOString()}`,
      );

    const baseQueryConditions = (qb: any) => {
      qb.where('user.isWatched = :isWatched', { isWatched: true })
        .andWhere('user.isDeactivated = :isDeactivated', {
          isDeactivated: false,
        })
        .andWhere('user.stateError = :stateError', { stateError: false })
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

      for (const user of usersToDispatch) {
        if (!user.username) continue;
        if (debug)
          this.logger.debug(
            `Acquisition run: Sending SQS message for ${user.username}`,
          );
        try {
          // Call sendMessage with only one argument, as per your AwsSqsService definition
          await this.awsSqsService.sendMessage({ username: user.username });
          dispatchedUsernames++;
          if (debug)
            this.logger.debug(
              `Acquisition run: Successfully sent ${user.username}`,
            );
        } catch (sqsErr: any) {
          this.logger.error(
            `Acquisition run: Failed to send SQS message for ${user.username}: ${sqsErr.message || sqsErr}`,
            sqsErr.stack,
          );
          errorCount++;
        }
      }
    }

    await this.updateLastAcquisitionTimestamp();

    const success =
      totalUsers > 0 && dispatchedUsernames > 0 && errorCount === 0;
    return {
      total: totalUsers,
      dispatched: dispatchedUsernames,
      errors: errorCount,
      success,
      message: success
        ? `Successfully dispatched ${dispatchedUsernames} out of ${totalUsers} users for content update.`
        : `Dispatched ${dispatchedUsernames} out of ${totalUsers} users. Errors: ${errorCount}. Check logs.`,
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

      // Call sendMessage with only one argument
      await this.awsSqsService.sendMessage({ username });

      this.logger.log(
        `Content update SQS message triggered for user ${username}`,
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
    todayStart.setHours(0, 0, 0, 0);

    const commonConditions: FindOptionsWhere<OrianeUser> = {
      isWatched: true,
      isDeactivated: false,
      stateError: false,
    };

    try {
      const total = await this.orianeUserRepository.count({
        where: commonConditions,
      });
      const fetchedToday = await this.orianeUserRepository.count({
        where: {
          ...commonConditions,
          lastFetched: MoreThanOrEqual(todayStart),
        },
      });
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
}
