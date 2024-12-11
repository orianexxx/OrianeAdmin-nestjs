import { Module } from '@nestjs/common';
import { ProtectedUsersController } from './protected.controller';
import { ProtectedUsersService } from './protected.service';
import { DatabaseModule } from 'src/database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [ProtectedUsersController],
  providers: [ProtectedUsersService],
})
export class ProtectedUserModule {}
