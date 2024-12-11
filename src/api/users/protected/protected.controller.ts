import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { ProtectedUsersService } from './protected.service';

@Controller('api/users/protected')
export class ProtectedUsersController {
  constructor(private readonly usersService: ProtectedUsersService) {}

  // GET: Obtener todos los usuarios protegidos
  @Get()
  async getAllUsers() {
    return await this.usersService.getAllUsers();
  }

  // GET: Obtener un usuario protegido por ID
  @Get(':id')
  async getUserById(@Param('id') id: string) {
    return await this.usersService.getUserById(id);
  }

  // POST: Crear un nuevo usuario protegido
  @Post()
  async createUser(@Body() user: any) {
    return await this.usersService.createUser(user);
  }

  // PUT: Actualizar un usuario protegido por ID
  @Put(':id')
  async updateUser(@Param('id') id: string, @Body() user: any) {
    return await this.usersService.updateUser(id, user);
  }

  // DELETE: Eliminar un usuario protegido por ID
  @Delete(':id')
  async deleteUser(@Param('id') id: string) {
    return await this.usersService.deleteUser(id);
  }
}
