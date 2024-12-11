import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';

@Injectable()
export class LogoutService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async logout(): Promise<void> {
    const supabase = this.supabaseService.getClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw new Error('Error while logging out: ' + error.message);
    }
  }
}
