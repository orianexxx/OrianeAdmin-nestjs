import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { LoginService } from './login.service';
import { LoginDto } from '../dto/login.dto';

@Controller('api/auth')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}

  @Post('login')
  async login(@Body() body: LoginDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }

    try {
      return await this.loginService.login(body.email, body.password);
    } catch (error) {
      throw error;
    }
  }
}
