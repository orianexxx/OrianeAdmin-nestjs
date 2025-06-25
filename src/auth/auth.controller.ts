import {
  Controller,
  Post,
  Body,
  BadRequestException,
  Req,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBody,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ConfirmForgotPasswordDto } from './dto/confirm-forgot-password.dto';
// import { RegisterDto } from './dto/register.dto';
// import { ConfirmRegistrationDto } from './dto/confirm-registration.dto';
import { Public } from '../decorators/public.decorator';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'User login' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 200,
    description: 'Login successful, returns tokens.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid input (e.g., missing fields).',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized (e.g., invalid credentials).',
  })
  async login(@Body() body: LoginDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }
    return this.authService.login(body.email, body.password);
  }

  // @Public()
  // @Post('signup')
  // @ApiOperation({ summary: 'User registration' })
  // @ApiBody({ type: RegisterDto })
  // @ApiResponse({
  //   status: HttpStatus.CREATED,
  //   description: 'User registration initiated.',
  // })
  // @ApiResponse({
  //   status: HttpStatus.BAD_REQUEST,
  //   description: 'Invalid input.',
  // })
  // @ApiResponse({
  //   status: HttpStatus.CONFLICT,
  //   description: 'User with this email already exists.',
  // })
  // async register(@Body() body: RegisterDto) {
  //   if (!body.email || !body.password) {
  //     throw new BadRequestException('Email and password are required');
  //   }
  //   return this.authService.register(body.email, body.password);
  // }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'User logout (requires authentication)' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Logout successful.' })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized (no token or invalid token).',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Missing or malformed authorization header.',
  })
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

  // @Public()
  // @Post('confirm-registration')
  // async confirmRegistration(@Body() body: ConfirmRegistrationDto) {
  //   if (!body.email || !body.code) {
  //     throw new BadRequestException('Email and code are required');
  //   }
  //   return this.authService.confirmRegistration(body.email, body.code);
  // }
}
