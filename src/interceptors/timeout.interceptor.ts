import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  RequestTimeoutException,
  Logger,
} from '@nestjs/common';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { timeout, catchError } from 'rxjs/operators';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TimeoutInterceptor.name);
  private readonly defaultTimeout: number;

  constructor(private readonly configService: ConfigService) {
    this.defaultTimeout = this.configService.get<number>(
      'HTTP_REQUEST_TIMEOUT_MS',
      5000,
    );
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // TODO: Allow overriding timeout duration via a decorator or metadata if needed for specific routes
    const requestTimeout = this.defaultTimeout;

    return next.handle().pipe(
      timeout(requestTimeout),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          const httpContext = context.switchToHttp();
          const request = httpContext.getRequest<Request>();
          this.logger.warn(
            `Request timeout after ${requestTimeout}ms for ${request.method} ${request.url}`,
          );
          return throwError(
            () =>
              new RequestTimeoutException(
                `Request timed out after ${requestTimeout / 1000} seconds.`,
              ),
          );
        }
        return throwError(() => err);
      }),
    );
  }
}
