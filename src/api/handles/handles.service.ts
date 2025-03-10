/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import * as Papa from 'papaparse';
import { SupabaseService } from '../../database/supabase.service';
import { type ApiFilter, applyFilters } from '../../utils/api';

@Injectable()
export class HandlesService {
  private readonly logger = new Logger(HandlesService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private getNextMonthStart(): string {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString();
  }
  async uploadCSV(file: Express.Multer.File): Promise<any> {
    console.log(
      '📥 Received file in service:',
      file ? file.originalname : 'No file',
    );

    if (!file) {
      throw new HttpException('No file uploaded', HttpStatus.BAD_REQUEST);
    }

    console.log(
      `📄 Processing file: ${file.originalname}, size: ${file.size} bytes.`,
    );

    const fileContent = file.buffer.toString('utf-8');

    return new Promise((resolve, reject) => {
      Papa.parse(fileContent, {
        header: false,
        skipEmptyLines: true,
        complete: async (result) => {
          console.log('✅ CSV parsed successfully. Rows:', result.data.length);

          const usernames = result.data.flat();
          console.log('🔹 Extracted usernames:', usernames);

          setImmediate(() => {
            this.processUsernames(usernames.map(String));
          });

          resolve({
            success: true,
            message: 'CSV received. Processing started in background.',
          });
        },
        error: (err) => {
          this.logger.error(`❌ Error parsing CSV: ${err.message}`);
          reject({ success: false, message: err.message });
        },
      });
    });
  }

  async processUsernames(usernames: string[]) {
    this.logger.log(
      `🔄 Starting processing for ${usernames.length} usernames.`,
    );

    for (const username of usernames) {
      try {
        this.logger.log(`🟡 Processing username: ${username}`);
        await this.addWatchedHandle(username);
        this.logger.log(`✅ Successfully processed username: ${username}`);
      } catch (error) {
        this.logger.error(
          `❌ Error processing ${username}: ${error.message || error}`,
        );
      }
    }

    this.logger.log('✅ Finished processing all usernames.');
  }

  async addUser(
    username: string,
    priority: string,
    environment: string,
  ): Promise<any> {
    this.logger.log(
      `🟡 Adding handle: ${username}, Priority: ${priority}, Env: ${environment}`,
    );

    try {
      if (!username) {
        this.logger.error('❌ Username is required.');
        throw new HttpException(
          'Username is required.',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!['low', 'medium', 'high'].includes(priority)) {
        this.logger.error(`❌ Invalid priority: ${priority}`);
        throw new HttpException(
          `Invalid priority value. Must be 'low', 'medium', or 'high'.`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const { data: existingHandles, error: fetchError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('username', username);

      if (fetchError) {
        this.logger.error(
          `❌ Database error checking existing handles: ${fetchError.message}`,
        );
        throw new HttpException(
          `Database error while checking existing handles: ${fetchError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (existingHandles && existingHandles.length > 0) {
        this.logger.warn(`⚠️ Username '${username}' already exists.`);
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
          check_frequency: 43200,
          priority: priority || 'medium',
          is_creator: true,
          is_deactivated: false,
          state_error: false,
          account_status: 'Pending',
          error_message: '',
          environment,
          last_checked: null,
          last_cursor: null,
          next_check_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          first_fetched: null,
        })
        .select()
        .single();

      if (saveError) {
        this.logger.error(`❌ Failed to save handle: ${saveError.message}`);
        throw new HttpException(
          `Failed to save handle: ${saveError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      this.logger.log(
        `✅ User '${username}' added. Profile collection will be scheduled.`,
      );
      return {
        message: `User '${username}' has been successfully added. Profile collection will be scheduled.`,
        data,
      };
    } catch (error) {
      this.logger.error(
        `❌ Unexpected error adding handle '${username}': ${error.message || error}`,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Unexpected error: ${error.message || 'Unknown error occurred.'}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async addWatchedHandle(username: string): Promise<any> {
    try {
      if (!username) {
        this.logger.error('❌ Username is required.');
        throw new HttpException(
          'Username is required.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const { data: existingHandles, error: fetchError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('username')
        .eq('username', username);

      if (fetchError) {
        this.logger.error(
          `❌ Database error checking existing handles: ${fetchError.message}`,
        );
        throw new HttpException(
          `Database error while checking existing handles: ${fetchError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (existingHandles && existingHandles.length > 0) {
        this.logger.warn(`⚠️ Username '${username}' already exists.`);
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
          check_frequency: 43200,
          priority: 'medium',
          is_watched: true,
          is_deactivated: false,
          state_error: false,
          account_status: 'Pending',
          error_message: '',
          environment: 'dev',
          last_checked: null,
          last_cursor: null,
          next_check_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          first_fetched: null,
        })
        .select()
        .single();

      if (saveError) {
        this.logger.error(`❌ Failed to save handle: ${saveError.message}`);
        throw new HttpException(
          `Failed to save handle: ${saveError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      this.logger.log(
        `✅ User '${username}' added. Profile collection will be scheduled.`,
      );
      return {
        message: `User '${username}' has been successfully added. Profile collection will be scheduled.`,
        data,
      };
    } catch (error) {
      this.logger.error(
        `❌ Unexpected error adding handle '${username}': ${error.message || error}`,
      );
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

  async getHandleByUsername(username: string): Promise<any[]> {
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

  async getHandle(
    environment: string,
    user_type: 'users' | 'watched',
    offset: number,
    limit: number,
    search?: string,
    filters?: ApiFilter[]
  ) {
    let query = this.supabase
      .getClient()
      .from('oriane_users')
      .select('*', { count: 'exact' })
      .eq('environment', environment);
  
    if (user_type === 'users') {
      query = query.eq('is_creator', true);
    }
    if (user_type === 'watched') {
      query = query.eq('is_watched', true);
    }
    if (search) {
      query = query.ilike('username', `%${search}%`);
    }
  
    query = applyFilters(query, filters);
  
    const { count, error: countError } = await query;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  
    if (offset >= count) {
      return { data: [], total: count };
    }
  
    query = query.range(offset, Math.min(offset + limit - 1, count - 1));
  
    const { data, error } = await query;
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  
    return {
      data,
      total: count ?? 0,
    };
  }

  async getHandlesWithVideoCounts(
    user_type: 'users' | 'watched',
    offset: number,
    limit: number,
    search?: string,
    filters?: ApiFilter[]
  ) {
    let query = this.supabase
      .getClient()
      .from('oriane_users')
      .select('username', { count: 'exact' });
    if (user_type === 'users') {
      query = query.eq('is_creator', true);
    }
    if (user_type === 'watched') {
      query = query.eq('is_watched', true);
    }
    if (search) {
      query = query.ilike('username', `%${search}%`);
    }
    query = applyFilters(query, filters);
    const { count, error: countError } = await query;
    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    if (offset >= count) {
      return { data: [], total: count };
    }
    query = query.range(offset, Math.min(offset + limit - 1, count - 1));
    const { data: users, error } = await query;
    if (error) {
      throw new HttpException(
        error.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const table = user_type === 'users' ? 'protected_content' : 'watched_content';
    const usernames = users.map(user => user.username);
    let videosData = [];
    if (usernames?.length > 0) {
      const { data: videosDataResult, error: videosError } = await this.supabase
        .getClient()
        .from(table)
        .select('code, username')
        .in('username', usernames);
      if (videosError) {
        throw new HttpException(
          videosError.message,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      videosData = videosDataResult;
    }
    const countsMap = videosData.reduce((acc: { [key: string]: number }, video) => {
      const key = video.username;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const usersWithVideoCounts = users.map(user => ({
      username: user.username,
      number_of_videos: countsMap[user.username] || 0,
    }));
    return {
      data: usersWithVideoCounts,
      total: count ?? 0,
    };
  }
  
  async getHandlesWithVideoCodes(
    user_type: 'users' | 'watched',
    offset: number,
    limit: number,
    search?: string,
  ) {
    let query = this.supabase
      .getClient()
      .from('oriane_users')
      .select('id, username', { count: 'exact' });
  
    if (user_type === 'users') {
      query = query.eq('is_creator', true);
    }
    if (user_type === 'watched') {
      query = query.eq('is_creator', false);
    }
    if (search) {
      query = query.ilike('username', `%${search}%`);
    }
  
    const { data: users = [], count, error: countError } = await query;
    if (countError) {
      throw new HttpException(countError.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    if (users.length === 0) {
      return { data: [], total: count ?? 0 };
    }
  
    const usernames = users.map((user) => user.username);
    const table = user_type === 'users' ? 'protected_content' : 'watched_content';
  
    let videosData = [];
    if (usernames.length > 0) {
      const { data: videosDataResult, error: videosError } = await this.supabase
        .getClient()
        .from(table)
        .select('username, code')
        .in('username', usernames);
  
      if (videosError) {
        throw new HttpException(videosError.message, HttpStatus.INTERNAL_SERVER_ERROR);
      }
  
      videosData = videosDataResult;
    }
  
    const videoCodesByUser = videosData.reduce((acc, video) => {
      if (!acc[video.username]) acc[video.username] = [];
      acc[video.username].push(video.code);
      return acc;
    }, {});
  
    const usersWithVideoCodes = users.map((user) => ({
      id: user.id,
      username: user.username,
      video_codes: videoCodesByUser[user.username] || [],
    }));
  
    return {
      data: usersWithVideoCodes,
      total: count ?? 0,
    };  
  }
}
