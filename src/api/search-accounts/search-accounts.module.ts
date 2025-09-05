import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AwsModule } from '../../aws/aws.module';
import { SearchAccountsController } from './search-accounts.controller';
import { SearchAccountsService } from './search-accounts.service';
import { SearchAccountsJobProcessor } from './search-accounts-job.processor';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { InstaProfile } from '../../entities/insta-profiles.entity';
import { SearchAccountJob } from '../../entities/search-account-job.entity';
import { SearchAccountResult } from '../../entities/search-account-result.entity';
import { HikerApiClientModule } from '../hiker-api-client/hiker-api-client.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrianeUser,
      InstaProfile,
      SearchAccountJob,
      SearchAccountResult,
    ]),
    AwsModule,
    HikerApiClientModule,
  ],
  controllers: [SearchAccountsController],
  providers: [SearchAccountsService, SearchAccountsJobProcessor],
  exports: [SearchAccountsService],
})
export class SearchAccountsModule {}
