import { Module, Global } from '@nestjs/common';
import { AwsCognitoService } from '../aws/aws.cognito.service';
import { SupabaseService } from './supabase.service';

@Global()
@Module({
  providers: [AwsCognitoService, SupabaseService],
  exports: [AwsCognitoService, SupabaseService],
})
export class DatabaseModule {}
