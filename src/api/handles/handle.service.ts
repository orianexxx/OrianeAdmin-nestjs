/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { SupabaseService } from '../../database/supabase.service';
import { ProfileCollectorService } from '../../tasks/profile/profileCollector.service';

@Injectable()
export class HandleService {
  private readonly logger = new Logger(HandleService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}

  private getNextMonthStart(): string {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString();
  }

  async addHandle(
    username: string,
    check_frequency: number,
    priority: string,
    environment: string,
    is_creator: boolean,
    is_watched: boolean,
  ): Promise<any> {
    try {
      if (!username) {
        throw new HttpException(
          'Username is required.',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!['low', 'medium', 'high'].includes(priority)) {
        throw new HttpException(
          `Invalid priority value. Must be 'low', 'medium', or 'high'.`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (typeof is_creator !== 'boolean') {
        throw new HttpException(
          'isCreator must be a boolean value.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const { data: existingHandles, error: fetchError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('username', username);

      if (fetchError) {
        throw new HttpException(
          `Database error while checking existing handles: ${fetchError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (existingHandles && existingHandles.length > 0) {
        throw new HttpException(
          `The username '${username}' already exists in the database.`,
          HttpStatus.CONFLICT,
        );
      }

      const { data, error: saveError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .insert({
          username,
          check_frequency: check_frequency || 60,
          priority: priority || 'medium',
          is_creator: is_creator,
          is_watched: is_watched,
          is_deactivated: false,
          state_error: false,
          account_status: 'Pending',
          error_message: '',
          environment,
          last_checked: new Date().toISOString(),
          last_cursor: null,
          next_check_at: this.getNextMonthStart(),
        })
        .select()
        .single();

      if (saveError) {
        throw new HttpException(
          `Failed to save handle: ${saveError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      try {
        const profile = await this.profileCollectorService.collectProfile(
          username,
          is_creator,
          environment,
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
            .eq('id', data.id);

          this.logger.warn(
            `Failed to scrape profile for handle ${username}. The profile does not exist in Instagram database.`,
          );
        } else {
          await this.supabase
            .getClient()
            .from('oriane_users')
            .update({
              account_status: 'Checked',
              state_error: false,
              error_message: '',
            })
            .eq('id', data.id);

          this.logger.log(`Profile scraped successfully for ${username}`);
        }
      } catch (err) {
        await this.supabase
          .getClient()
          .from('oriane_users')
          .update({
            account_status: 'Error',
            state_error: true,
            error_message:
              err.message || 'Unknown error occurred during scrape',
          })
          .eq('id', data.id);

        this.logger.error(
          `Error scraping profile for ${username}: ${err.message}`,
        );
      }

      return {
        message: `User '${username}' has been successfully added.`,
        data,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        `Unexpected error: ${error.message || 'Unknown error occurred.'}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async updateHandle(
    username: string,
    updates: {
      username?: string;
      priority?: string;
      is_creator?: boolean;
      is_watched?: boolean;
    },
  ): Promise<any> {
    const { data: existingUser, error: fetchError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();

    if (fetchError || !existingUser) {
      throw new HttpException(
        `User with username ${username} not found.`,
        HttpStatus.NOT_FOUND,
      );
    }

    const { error: deleteProfileError } = await this.supabase
      .getClient()
      .from('insta_profiles')
      .delete()
      .eq('username', username);

    if (deleteProfileError) {
      throw new HttpException(
        `Failed to delete associated profile in insta_profiles: ${deleteProfileError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const updatedData = {
      ...updates,
      account_status: 'Checked',
      state_error: false,
      error_message: '',
    };

    const { data: updateResult, error: updateError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update(updatedData)
      .eq('username', username)
      .select('*');

    if (updateError) {
      throw new HttpException(
        `Failed to update user: ${updateError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (!updateResult || updateResult.length === 0) {
      throw new HttpException(
        'Update was successful but no rows were modified.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return {
      message: 'User updated successfully.',
      updatedUser: updateResult[0],
    };
  }

  async deactivateHandle(id: string): Promise<any> {
    const updates = {
      is_deactivated: true,
      next_check_at: null,
      last_cursor: new Date().toISOString(),
    };

    const { data, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update(updates)
      .eq('id', id)
      .single();

    if (error) {
      throw new HttpException(
        `Failed to update handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async activateHandle(id: string): Promise<any> {
    const updates = {
      is_deactivated: false,
      next_check_at: this.getNextMonthStart(),
      last_cursor: null,
    };

    const { data, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update(updates)
      .eq('id', id)
      .single();

    if (error) {
      throw new HttpException(
        `Failed to update handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async listHandles(environment: string): Promise<any[]> {
    if (!environment) {
      throw new HttpException(
        'Environment is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { data, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select(
        `
        *,
        insta_profiles (id, username)
      `,
      )
      .eq('environment', environment);

    if (error) {
      throw new HttpException(
        `Failed to list handles: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async getHandle(username: string): Promise<any[]> {
    const { data, error } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        throw new HttpException(
          `User with username '${username}' not found.`,
          HttpStatus.NOT_FOUND,
        );
      }
      throw new HttpException(
        `Failed to get handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data;
  }
}
