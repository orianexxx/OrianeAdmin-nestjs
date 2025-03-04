import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    console.log('=== Incoming Request ===');
    console.log('Headers:', req.headers);
    console.log('Body:', req.body);
    next();
  }
}
