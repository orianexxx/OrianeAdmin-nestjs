import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') || '';
    this.logger.log(
      `Incoming Request: ${method} ${originalUrl} - IP: ${ip} - UserAgent: ${userAgent}`,
    );

    // WARNING: Logging request body can expose sensitive data.
    // TODO: In a production environment, sanitize or omit sensitive fields from req.body before logging.
    // For example, you might have a helper function: const sanitizedBody = sanitize(req.body);
    if (
      process.env.NODE_ENV === 'development' &&
      Object.keys(req.body).length > 0
    ) {
      this.logger.debug('Request Body:', JSON.stringify(req.body));
    }
    if (
      process.env.NODE_ENV === 'development' &&
      Object.keys(req.headers).length > 0
    ) {
      this.logger.debug('Request Headers:', req.headers);
    }

    const now = Date.now();
    res.on('finish', () => {
      const { statusCode } = res;
      const contentLength = res.get('content-length');
      const duration = Date.now() - now;

      this.logger.log(
        `Response: ${method} ${originalUrl} ${statusCode} ${contentLength || '-'}b - ${duration}ms - IP: ${ip} - UserAgent: ${userAgent}`,
      );
    });

    next();
  }
}
