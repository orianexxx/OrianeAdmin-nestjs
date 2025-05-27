import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { HikerApiClientService } from './hiker-api-client.service';
import { HikerController } from './hiker-api-client.controller';

@Module({
  imports: [HttpModule],
  controllers: [HikerController],
  providers: [HikerApiClientService],
  exports: [HikerApiClientService],
})
export class HikerApiClientModule {}
