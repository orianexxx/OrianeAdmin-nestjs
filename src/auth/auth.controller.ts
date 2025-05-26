import {
  Controller,
  Post,
  Body,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ConfirmForgotPasswordDto } from './dto/confirm-forgot-password.dto';
import { ConfirmRegistrationDto } from './dto/confirm-registration.dto';
import { Public } from 'src/decorators/public.decorator';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';
@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() body: LoginDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }
    return this.authService.login(body.email, body.password);
  }

  @Public()
  @Post('signup')
  async register(@Body() body: RegisterDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }
    return this.authService.register(body.email, body.password);
  }

  @Post('logout')
  async logout(@Req() req) {
    const accessToken = req.headers.authorization.split(' ')[1];
    await this.authService.logout(accessToken);
    return { message: 'Logout successful' };
  }

  @Public()
  @Post('recover')
  async recoverPassword(@Body() body: ForgotPasswordDto) {
    if (!body.email) {
      throw new BadRequestException('Email is required');
    }
    return this.authService.recoverPassword(body.email);
  }

  @Public()
  @Post('confirm-recover')
  async confirmRecoverPassword(@Body() body: ConfirmForgotPasswordDto) {
    if (!body.email || !body.code || !body.newPassword) {
      throw new BadRequestException(
        'Email, code, and newPassword are required',
      );
    }
    return this.authService.confirmRecoverPassword(
      body.email,
      body.code,
      body.newPassword,
    );
  }
  @Public()
  @Post('confirm-registration')
  async confirmRegistration(@Body() body: ConfirmRegistrationDto) {
    if (!body.email || !body.code) {
      throw new BadRequestException('Email and code are required');
    }
    return this.authService.confirmRegistration(body.email, body.code);
  }
}
