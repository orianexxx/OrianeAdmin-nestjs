/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { SupabaseService } from 'src/database/supabase.service';
import { ProfileCollectorService } from 'src/tasks/profile/profileCollector.service';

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
    checkFrequency: number,
    priority: string,
    environment: string,
    isCreator: boolean,
  ): Promise<any> {
    const { data: existingHandles, error: fetchError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('username')
      .eq('username', username);

    if (fetchError) {
      throw new HttpException(
        `Database error: ${fetchError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (existingHandles && existingHandles.length > 0) {
      throw new HttpException(
        'Handle already exists in database',
        HttpStatus.BAD_REQUEST,
      );
    }

    const nextCheckAt = this.getNextMonthStart();

    const { data, error: saveError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .insert({
        username,
        check_frequency: checkFrequency || 43200,
        priority: priority || 'medium',
        next_check_at: nextCheckAt,
        is_creator: isCreator,
        is_deactivated: false,
        error_state: false,
        environment,
      })
      .single();

    if (saveError) {
      throw new HttpException(
        `Failed to save handle: ${saveError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async updateHandle(
    currentUsername: string,
    updates: {
      username?: string;
      checkFrequency?: number;
      priority?: string;
      isCreator?: boolean;
    },
  ): Promise<any> {
    console.log('Iniciando actualización para:', currentUsername);
    console.log('Datos a actualizar:', updates);

    const { data: existingHandle, error: fetchError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .select('*')
      .eq('username', currentUsername)
      .single();

    if (fetchError) {
      console.error('Error al buscar el usuario:', fetchError);
      throw new HttpException(
        `Database error: ${fetchError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (!existingHandle) {
      console.error('Usuario no encontrado:', currentUsername);
      throw new HttpException(
        'Handle not found in database',
        HttpStatus.NOT_FOUND,
      );
    }

    console.log('Usuario encontrado:', existingHandle);

    const { data, error: updateError } = await this.supabase
      .getClient()
      .from('oriane_users')
      .update({
        ...updates,
      })
      .eq('username', currentUsername)
      .single();

    if (updateError) {
      console.error('Error al actualizar el usuario:', updateError);
      throw new HttpException(
        `Failed to update handle: ${updateError.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    console.log('Usuario actualizado con éxito:', data);
    return data;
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
