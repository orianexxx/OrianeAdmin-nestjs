import { Injectable } from '@nestjs/common';
import { AwsCognitoService } from '../aws/aws.cognito.service';

@Injectable()
export class AuthService {
  constructor(private readonly awsCognitoService: AwsCognitoService) {}

  async login(email: string, password: string): Promise<any> {
    try {
      const result = await this.awsCognitoService.authenticateUser(
        email,
        password,
      );
      return {
        success: true,
        statusCode: 200,
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 401,
        message: error.message || 'Authentication failed',
      };
    }
  }

  async register(email: string, password: string): Promise<any> {
    try {
      await this.awsCognitoService.registerUser(email, password);
      return {
        success: true,
        statusCode: 201,
        message: 'User registered successfully. Please verify your email.',
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 400,
        message: error.message || 'Registration failed',
      };
    }
  }

  async recoverPassword(email: string): Promise<any> {
    try {
      await this.awsCognitoService.forgotPassword(email);
      return {
        success: true,
        statusCode: 200,
        message: 'Password recovery email sent. Please check your inbox.',
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 500,
        message: error.message || 'Failed to initiate password recovery',
      };
    }
  }

  async confirmRecoverPassword(
    email: string,
    code: string,
    newPassword: string,
  ): Promise<any> {
    try {
      await this.awsCognitoService.confirmForgotPassword(
        email,
        code,
        newPassword,
      );
      return {
        success: true,
        statusCode: 200,
        message: 'Password has been reset successfully.',
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 500,
        message: error.message || 'Failed to confirm password recovery',
      };
    }
  }

  async confirmRegistration(email: string, code: string): Promise<any> {
    try {
      await this.awsCognitoService.confirmRegistration(email, code);
      return {
        success: true,
        statusCode: 200,
        message: 'Email confirmed successfully.',
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 500,
        message: error.message || 'Failed to confirm email',
      };
    }
  }

  async logout(email: string): Promise<any> {
    try {
      await this.awsCognitoService.logoutUser(email);
      return {
        success: true,
        statusCode: 200,
        message: 'User logged out successfully.',
      };
    } catch (error) {
      return {
        success: false,
        statusCode: 500,
        message: error.message || 'Failed to log out user',
      };
    }
  }
}
