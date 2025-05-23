import {
  Controller,
  Post,
  Body,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { LoginService } from './login.service';
import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { ConfirmForgotPasswordDto } from '../dto/confirm-forgot-password.dto';
import { ConfirmRegistrationDto } from '../dto/confirm-registration.dto';

@ApiTags('Authentication')
@Controller('auth')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}
  @ApiOperation({
    summary: 'User login',
    description: 'Allows a user to log in with their email and password.',
  })
  @ApiResponse({
    status: 200,
    description: 'User logged in successfully.',
    schema: {
      example: {
        accessToken: 'eyJraWQiOiJLTk0...',
        idToken: 'eyJhbGciOiJSUzI1NiIsIn...',
        refreshToken: 'eyJjdHkiOiJKV1Q...',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Email and password are required.',
  })
  @ApiResponse({
    status: 401,
    description: 'Invalid credentials.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error.',
  })
  @ApiBody({
    description: 'Login details',
    type: LoginDto,
    examples: {
      example: {
        summary: 'Valid login data',
        value: {
          email: 'example@example.com',
          password: 'password123',
        },
      },
    },
  })
  @Post('login')
  async login(@Body() body: LoginDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }

    try {
      return await this.loginService.login(body.email, body.password);
    } catch (error) {
      console.error('Login error:', error.message);
      throw new HttpException(
        'An error occurred during login',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @ApiOperation({
    summary: 'User registration',
    description: 'Allows a new user to register with email and password.',
  })
  @ApiResponse({
    status: 201,
    description: 'User registered successfully.',
    schema: {
      example: {
        message: 'User registered successfully. Please verify your email.',
        user: {
          id: '123',
          email: 'example@example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid registration data.',
  })
  @ApiBody({
    description: 'Registration details',
    type: RegisterDto,
    examples: {
      example: {
        summary: 'Valid registration data',
        value: {
          email: 'example@example.com',
          password: 'securePassword123',
        },
      },
    },
  })
  @Post('signup')
  async register(@Body() body: RegisterDto) {
    if (!body.email || !body.password) {
      throw new BadRequestException('Email and password are required');
    }

    try {
      return await this.loginService.register(body.email, body.password);
    } catch (error) {
      console.error('Registration error:', error.message);
      throw new HttpException(
        'An error occurred during registration',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @ApiOperation({
    summary: 'Password recovery',
    description: 'Allows a user to recover their password via email.',
  })
  @ApiResponse({
    status: 200,
    description: 'Password recovery email sent successfully.',
    schema: {
      example: {
        message: 'Password recovery email sent. Please check your inbox.',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Email is required.',
  })
  @ApiBody({
    description: 'Password recovery details',
    type: ForgotPasswordDto,
    examples: {
      example: {
        summary: 'Valid password recovery data',
        value: {
          email: 'example@example.com',
        },
      },
    },
  })
  @Post('recover')
  async recoverPassword(@Body() body: ForgotPasswordDto) {
    if (!body.email) {
      throw new BadRequestException('Email is required');
    }

    try {
      return await this.loginService.recoverPassword(body.email);
    } catch (error) {
      console.error('Password recovery error:', error.message);
      throw new HttpException(
        'An error occurred during password recovery',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @ApiOperation({
    summary: 'Confirm password recovery',
    description:
      'Confirms password reset using verification code sent to email.',
  })
  @ApiResponse({
    status: 200,
    description: 'Password has been reset successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Missing required fields.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error.',
  })
  @ApiBody({
    description: 'Password reset confirmation',
    type: ConfirmForgotPasswordDto,
    examples: {
      example: {
        summary: 'Valid confirmation data',
        value: {
          email: 'example@example.com',
          code: '123456',
          newPassword: 'NewSecurePassword!123',
        },
      },
    },
  })
  @Post('confirm-recover')
  async confirmRecoverPassword(@Body() body: ConfirmForgotPasswordDto) {
    if (!body.email || !body.code || !body.newPassword) {
      throw new BadRequestException(
        'Email, code, and newPassword are required',
      );
    }

    try {
      return await this.loginService.confirmRecoverPassword(
        body.email,
        body.code,
        body.newPassword,
      );
    } catch (error) {
      console.error('Confirm recovery error:', error.message);
      throw new HttpException(
        'An error occurred during password reset confirmation',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @ApiOperation({
    summary: 'Confirm email registration',
    description:
      'Confirms user registration using verification code sent to email.',
  })
  @ApiResponse({
    status: 200,
    description: 'Email confirmed successfully.',
    schema: {
      example: {
        success: true,
        statusCode: 200,
        message: 'Email confirmed successfully.',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Missing required fields.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error.',
  })
  @ApiBody({
    description: 'Email confirmation details',
    type: ConfirmRegistrationDto,
    examples: {
      example: {
        summary: 'Valid confirmation data',
        value: {
          email: 'example@example.com',
          code: '123456',
        },
      },
    },
  })
  @Post('confirm-registration')
  async confirmRegistration(@Body() body: ConfirmRegistrationDto) {
    if (!body.email || !body.code) {
      throw new BadRequestException('Email and code are required');
    }

    try {
      return await this.loginService.confirmRegistration(body.email, body.code);
    } catch (error) {
      console.error('Confirm registration error:', error.message);
      throw new HttpException(
        'An error occurred during email confirmation',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
