import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from 'src/database/supabase.service';

@Injectable()
export class HandleService {
  constructor(private readonly supabase: SupabaseService) {}

  async addHandle(
    username: string,
    checkFrequency: number,
    priority: string,
    environment: string,
  ) {
    if (!username || !checkFrequency || !environment) {
      throw new HttpException(
        'Username, checkFrequency, and environment are required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { data, error } = await this.supabase
      .getClient()
      .from('handles')
      .insert({
        username,
        check_frequency: checkFrequency,
        priority: priority || 'medium',
        next_check_at: new Date().toISOString(),
        environment,
      });

    if (error) {
      throw new HttpException(
        `Failed to add handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async updateHandle(
    username: string,
    environment: string,
    checkFrequency?: number,
    priority?: string,
  ) {
    if (!username || !environment) {
      throw new HttpException(
        'Username and environment are required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { data, error } = await this.supabase
      .getClient()
      .from('handles')
      .update({
        check_frequency: checkFrequency,
        priority,
      })
      .eq('username', username)
      .eq('environment', environment)
      .single();

    if (error) {
      throw new HttpException(
        `Failed to update handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return data;
  }

  async deleteHandle(username: string, environment: string) {
    if (!username || !environment) {
      throw new HttpException(
        'Username and environment are required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { error } = await this.supabase
      .getClient()
      .from('handles')
      .delete()
      .eq('username', username)
      .eq('environment', environment);

    if (error) {
      throw new HttpException(
        `Failed to delete handle: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return { message: 'Handle deleted successfully' };
  }

  async listHandles(environment: string) {
    const { data, error } = await this.supabase
      .getClient()
      .from('handles')
      .select('*')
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
