import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { Observable } from 'rxjs/internal/Observable';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  private readonly logger = new Logger(JwtAuthGuard.name);
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    this.logger.debug(`Route isPublic: ${isPublic}`);
    if (isPublic) {
      return true;
    }

    this.logger.debug('Route is not public, proceeding to JWT validation');
    try {
      const canProceed = (await super.canActivate(context)) as boolean;
      this.logger.debug(`JWT validation result: ${canProceed}`);
      return canProceed;
    } catch (error: any) {
      this.logger.warn(`JWT validation failed: ${error.message}`);
      throw error;
    }
  }
}
