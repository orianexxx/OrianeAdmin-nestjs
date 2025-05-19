import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { OrianeUser } from 'src/entities/oriane-user.entity';

@Injectable()
export class AcquisitionService {
  private readonly logger = new Logger(AcquisitionService.name);

  constructor(
    private readonly userRepository: Repository<OrianeUser>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Run acquisition
   * @description This function runs the acquisition by fetching the users from the database
   *   (and counting them first) and then sending them—page by page—to SQS,
   *   with per‑message error handling.
   * @param debug  If true, emit detailed debug logs
   * @returns {total: number, dispatched: number, success: boolean, message: string}
   */
  async runAcquisition(debug = false): Promise<{
    total: number;
    dispatched: number;
    errors: number;
    success: boolean;
    message: string;
  }> {
    const limit = 1000;
    let dispatchedUsernames = 0;
    // 1) Init SQS
    const queueUrl = this.configService.get<string>('AWS_SQS_CONTENT_URL');
    if (!queueUrl)
      throw new Error('Missing AWS_SQS_CONTENT_URL in environment');
    const awsService = new AwsSqsService(this.configService, queueUrl);
    await awsService.onModuleInit();
    // 2) Build date‐cutoff
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (debug) this.logger.debug(`cutoff = ${today.toISOString()}`);
    // 3) Count total
    const countQuery = this.db
      .getClient()
      .from('oriane_users')
      .select('username', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false)
      .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`);
    if (debug) this.logger.debug(`running count query…`);
    const { count: totalUsers, error: countErr } = await countQuery;
    if (countErr) {
      this.logger.error(`Count failed: ${countErr.message}`);
      throw new HttpException(
        'Failed to count watched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    if (debug) this.logger.debug(`totalUsers = ${totalUsers}`);
    // 4) Page through everyone
    for (let offset = 0; offset < (totalUsers ?? 0); offset += limit) {
      if (debug) this.logger.debug(`fetching users offset=${offset}`);
      const { data: users, error: fetchErr } = await this.db
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('is_watched', true)
        .eq('is_deactivated', false)
        .eq('state_error', false)
        .or(`last_fetched.is.null,last_fetched.lt.${today.toISOString()}`)
        .range(offset, offset + limit - 1);
      if (fetchErr) {
        this.logger.error(
          `Fetch failed at offset ${offset}: ${fetchErr.message}`,
        );
        continue;
      }
      if (!users?.length) {
        if (debug)
          this.logger.debug(`o users at offset ${offset}, done paging`);
        break;
      }
      if (debug) this.logger.debug(`got ${users.length} users`);
      for (const { username } of users) {
        if (!username) continue;
        if (debug) this.logger.debug(`sending for ${username}`);
        try {
          await awsService.sendMessage({ username });
          dispatchedUsernames++;
          if (debug) this.logger.debug(`successfully sent ${username}`);
        } catch (err: any) {
          this.logger.error(
            `Failed to send message for ${username}: ${err.message || err}`,
          );
        }
      }
    }
    // 6) Stamp global_events.last_acquisition_at
    await this.updateWatchedContentTimestamp();
    // 7) Return
    const total = totalUsers || 0;
    const dispatched = dispatchedUsernames;
    const success = total > 0 && dispatched > 0;
    return {
      total,
      dispatched,
      errors: total - dispatched,
      success,
      message: success
        ? `Successfully dispatched ${dispatched} out of ${total} users for content update`
        : `Dispatched ${dispatched} out of ${total} users (check logs for failures)`,
    };
  }

  /**
   * Run acquisition by username
   * @param username
   * @description This function runs the acquisition by fetching the user from the database and sending them to the queue.
   * It also updates the timestamp of the watched users updates.
   * @returns {status: string, message: string}
   */
  async runAcquisitionByUsername(username: string): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const { data: user, error: userError } = await this.db
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('username', username)
        .single();
      if (userError || !user) {
        throw new HttpException(
          `User not found: ${username}`,
          HttpStatus.NOT_FOUND,
        );
      }
      const queueUrl = this.configService.get<string>('AWS_SQS_CONTENT_URL');
      if (!queueUrl) {
        throw new Error('Missing AWS_SQS_CONTENT_URL in environment');
      }
      const awsService = new AwsSqsService(this.configService, queueUrl);
      await awsService.onModuleInit();
      await awsService.sendMessage({ username }).catch((err) => {
        this.logger.error(
          `Failed to send message for ${username}: ${err.message}`,
        );
      });
      return {
        success: true,
        message: `Content update triggered for ${username}`,
      };
    } catch (error) {
      this.logger.error(
        `Error updating watched users content: ${error.message}`,
      );
      return {
        success: false,
        message: `Failed to run update watched user content for ${username}`,
      };
    }
  }

  /**
   * Get the progress of the acquisition
   * @description This function gets the progress of the acquisition by fetching the total number of watched users and the number of users fetched today.
   * @returns {total: number, fetched: number, progress: number}
   */
  async getAcquisitionProgress(): Promise<{
    total: number;
    fetched: number;
    progress: number;
  }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(todayStart.getDate() + 1);
    const { count: total, error: totalError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false);
    if (totalError) {
      throw new HttpException(
        'Error fetching total watched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const { count: fetchedToday, error: todayError } = await this.db
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact', head: true })
      .eq('is_watched', true)
      .eq('is_deactivated', false)
      .eq('state_error', false)
      .gte('last_fetched', todayStart.toISOString())
      .lt('last_fetched', tomorrowStart.toISOString());
    if (todayError) {
      throw new HttpException(
        'Error fetching today-fetched users',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const progress = Math.round((fetchedToday / total) * 100 * 100) / 100;
    return {
      total,
      fetched: fetchedToday,
      progress,
    };
  }

  /**
   * Get the last acquisition timestamp
   * @description This function gets the last acquisition timestamp from the database.
   * @returns {string}
   */
  async getLastAcquisitionTimestamp(): Promise<string> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('global_events')
      .select('last_acquisition_at')
      .eq('id', 0)
      .single();
    if (error) {
      throw new HttpException(
        'Failed to get last content collector timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data?.last_acquisition_at || null;
  }

  /**
   * Update the watched content timestamp
   * @description This function updates the watched content timestamp in the database.
   * @returns {status: string, message: string, data?: any[]}
   */
  private async updateWatchedContentTimestamp(): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase
      .from('global_events')
      .update({ last_acquisition_at: new Date().toISOString() })
      .eq('id', 0)
      .single();
    if (error) {
      this.logger.error(
        `❌ Failed to update watched_users_updates timestamp: ${error.message}`,
      );
      throw new HttpException(
        'Failed to update last execution timestamp',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    this.logger.log(`🕒 Successfully updated watched_users_updates timestamp`);
  }
}
