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
  ) { }

  private getNextMonthStart(): string {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString();
  }

  async addHandle(
    username: string,
    checkFrequency: number,
    priority: string,
    environment: string,
    isCreator: boolean,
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

      if (typeof isCreator !== 'boolean') {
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

      const currentTime = new Date();
      const nextCheckAt = new Date(
        currentTime.getTime() + (checkFrequency || 60) * 60000,
      );

      const { data, error: saveError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .insert({
          username,
          check_frequency: checkFrequency || 60,
          priority: priority || 'medium',
          next_check_at: nextCheckAt,
          is_creator: isCreator,
          is_deactivated: false,
          state_error: false,
          account_status: 'Unchecked',
          error_message: '',
          environment,
        })
        .single();

      if (saveError) {
        throw new HttpException(
          `Failed to save handle: ${saveError.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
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
    updates: { username?: string; priority?: string; is_creator?: boolean },
  ): Promise<any> {
    console.log('Username recibido para actualizar:', username);

    const { data: existingUser, error: fetchError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .eq('username', username)
      .single();

    if (fetchError || !existingUser) {
      console.error('Usuario no encontrado o error al buscar:', fetchError);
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
      account_status: 'Unchecked',
      state_error: false,
      error_message: '',
    };

    console.log('Datos para actualizar:', updatedData);

    const { data: updateResult, error: updateError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update(updatedData)
      .eq('username', username)
      .select('*');

    if (updateError) {
      console.error('Error al actualizar el usuario:', updateError);
      throw new HttpException(
        `Failed to update user: ${updateError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    console.log('Resultado de la actualización:', updateResult);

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

  async deactivateUserHandle(id: string, isDeactivated: boolean): Promise<any> {
    const updates = {
      is_deactivated: isDeactivated,
      next_check_at: isDeactivated ? null : this.getNextMonthStart(),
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

  async listHandles(environment: string = 'dev'): Promise<any[]> {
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
}
