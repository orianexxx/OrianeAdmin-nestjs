import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { HikerApiClientService } from './hikerApiClient.service';
import { HikerController } from '../../api/hiker-api-client/hikerApiClient.controller';

@Module({
  imports: [HttpModule, ConfigModule],
  providers: [HikerApiClientService],
  controllers: [HikerController],
  exports: [HikerApiClientService],
})
export class HikerApiClientModule { }
