import { Injectable } from '@nestjs/common';
import { AwsCognitoService } from '../../../database/aws-cognito.service';

@Injectable()
export class LogoutService {
  constructor(private readonly awsCognitoService: AwsCognitoService) {}

  async logout(email: string): Promise<void> {
    await this.awsCognitoService.logoutUser(email);
  }
}
