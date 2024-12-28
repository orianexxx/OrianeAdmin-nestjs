import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class HttpAuthGuard extends AuthGuard('supabase') {
  getRequest(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    console.log('Incoming request headers:', req.headers);
    console.log('Authorization header:', req.headers.authorization);
    return req;
  }
}
