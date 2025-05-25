import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class FileLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(FileLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();

    if (request.file) {
      this.logger.log(
        `File received by Multer: Name: ${request.file.originalname}, Size: ${request.file.size}, MIME Type: ${request.file.mimetype}`,
      );
    } else if (request.files) {
      this.logger.log(
        `Files received by Multer: Count: ${request.files.length}`,
      );
      request.files.forEach((file: Express.Multer.File) => {
        this.logger.log(
          `  File: Name: ${file.originalname}, Size: ${file.size}, MIME Type: ${file.mimetype}`,
        );
      });
    } else {
      this.logger.debug(
        'FileLoggingInterceptor: No file present on request at this stage (or no file uploaded).',
      );
    }

    return next.handle().pipe(
      tap(() => {
        if (request.file) {
          this.logger.log(
            `File processing finished for: ${request.file.originalname}`,
          );
        } else if (request.files) {
          this.logger.log(
            `Files processing finished for request to ${request.url}`,
          );
        }
      }),
    );
  }
}
