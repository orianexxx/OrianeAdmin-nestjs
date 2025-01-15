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
import { RecoverPasswordDto } from '../dto/recoverpassword.dto';

@ApiTags('Authentication')
@Controller('api/auth')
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
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        user: {
          id: '123',
          email: 'example@example.com',
          name: 'John Doe',
        },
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
    type: RecoverPasswordDto,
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
  async recoverPassword(@Body() body: RecoverPasswordDto) {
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
}
