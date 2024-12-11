import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { LoginService } from './login.service';
import { LoginDto } from '../dto/login.dto';

@Controller('api/auth/login')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}

  @Post()
  async login(@Body() body: LoginDto) {
    try {
      const result = await this.loginService.login(body.email, body.password);

      if (!result) {
        throw new BadRequestException('Invalid credentials');
      }

      return {
        message: 'Login successful',
        accessToken: result.access_token,
        user: result.user,
      };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}
