import { Module } from '@nestjs/common';
import { WatchedUsersController } from './watched.controller';
import { WatchedUsersService } from './watched.service';
import { DatabaseModule } from 'src/database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [WatchedUsersController],
  providers: [WatchedUsersService],
})
export class WatchedUserModule {}
