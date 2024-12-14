import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private client: SupabaseClient;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new InternalServerErrorException(
        'Supabase URL or Key is not defined in environment variables',
      );
    }

    this.client = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    console.log('Supabase client initialized successfully');
  }

  getClient(): SupabaseClient {
    if (!this.client) {
      throw new InternalServerErrorException(
        'Supabase client is not initialized',
      );
    }
    return this.client;
  }
}
