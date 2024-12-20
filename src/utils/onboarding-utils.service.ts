import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { SupabaseService } from '../database/supabase.service';

@Injectable()
export class OnboardingUtilsService {
  constructor(private readonly supabase: SupabaseService) {}

  async createOnboardingQueue(
    username: string,
    selectedContentIds: number[],
    environment: string,
  ): Promise<{ success: boolean; message: string }> {
    const { error } = await this.supabase
      .getClient()
      .from('onboarding_status')
      .insert({
        username,
        status: 'queued',
        selected_content_ids: selectedContentIds,
        environment,
      })
      .single();

    if (error) {
      throw new HttpException(
        `Failed to create onboarding queue: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return { success: true, message: 'Onboarding queue created successfully' };
  }

  async getOnboardingStatus(username: string, environment: string) {
    const { data, error } = await this.supabase
      .getClient()
      .from('onboarding_status')
      .select('*')
      .eq('username', username)
      .eq('environment', environment)
      .single();

    if (error) {
      throw new HttpException(
        `Failed to fetch onboarding status: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return data;
  }
}
