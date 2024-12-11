import { Controller, Post, Body } from '@nestjs/common';
import { LoginService } from './login.service';

@Controller('api/auth/login')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}

  @Post()
  async login(@Body() body: { email: string; password: string }) {
    return await this.loginService.login(body.email, body.password);
  }
}
