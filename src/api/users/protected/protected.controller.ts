import { Controller, Get } from '@nestjs/common';
import { ProtectedUsersService } from './protected.service';

@Controller('api/users/protected')
export class ProtectedUsersController {
  constructor(private readonly usersService: ProtectedUsersService) {}

  @Get()
  async getAllUsers() {
    return await this.usersService.getAllUsers();
  }
}
