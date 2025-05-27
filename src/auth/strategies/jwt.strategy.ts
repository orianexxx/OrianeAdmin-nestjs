import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import * as jwksRsa from 'jwks-rsa';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private configService: ConfigService) {
    super({
      secretOrKeyProvider: jwksRsa.passportJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 5,
        jwksUri: `https://cognito-idp.${configService.get<string>(
          'AWS_REGION',
        )}.amazonaws.com/${configService.get<string>(
          'COGNITO_USER_POOL_ID',
        )}/.well-known/jwks.json`,
      }),
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      audience: configService.get<string>('COGNITO_CLIENT_ID'),
      issuer: `https://cognito-idp.${configService.get<string>(
        'AWS_REGION',
      )}.amazonaws.com/${configService.get<string>('COGNITO_USER_POOL_ID')}`,
      algorithms: ['RS256'],
    });
  }

  async validate(payload: any) {
    if (!payload || !payload.email_verified) {
      throw new UnauthorizedException('Email not verified');
    }
    const roles = payload['cognito:groups'] || [];
    return {
      userId: payload.sub,
      email: payload.email,
      name: payload.name || payload['cognito:username'],
      roles,
    };
  }
}
