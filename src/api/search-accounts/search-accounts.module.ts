import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SearchAccountsController } from './search-accounts.controller';
import { SearchAccountsService } from './search-accounts.service';
import { OrianeUser } from '../../entities/oriane-user.entity';
import { InstaProfile } from '../../entities/insta-profiles.entity';
import { HikerApiClientModule } from '../hiker-api-client/hiker-api-client.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrianeUser, InstaProfile]),
    HikerApiClientModule,
  ],
  controllers: [SearchAccountsController],
  providers: [SearchAccountsService],
  exports: [SearchAccountsService],
})
export class SearchAccountsModule {}
