import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { proxyInstagram } from './proxy';
import * as dotenv from 'dotenv';
import * as crypto from 'crypto';
import * as express from 'express';
import { ConfigService } from '@nestjs/config';
import { TimeoutInterceptor } from './interceptors/timeout.interceptor';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { RolesGuard } from './guards/roles.guard';

dotenv.config();

if (!globalThis.crypto) {
  globalThis.crypto = crypto.webcrypto as unknown as Crypto;
}

export const AWS_REGION = process.env.AWS_REGION || '';
export const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID || '';
export const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY || '';
export const AWS_SQS_QUEUE_URL = process.env.AWS_SQS_QUEUE_URL || '';
export const BASE_PATH = process.env.BASE_PATH || '/';
const CORS_FRONT = process.env.CORS_FRONT || 'http://localhost:5173';
const CORS_MC = process.env.CORS_MC || 'https://manychat.com';
const CORS_BACK = process.env.CORS_BACK || 'http://localhost:3000';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  app.setGlobalPrefix(BASE_PATH.replace(/\/$/, ''));

  const allowedOrigins = [
    CORS_FRONT.replace(/\/$/, ''),
    CORS_MC.replace(/\/$/, ''),
    CORS_BACK.replace(/\/$/, ''),
  ];

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        callback(null, true);
      } else {
        logger.warn(`CORS policy blocked origin: ${origin}`);
        callback(new Error(`CORS policy does not allow origin: ${origin}`));
      }
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const reflector = app.get(Reflector);
  app.useGlobalGuards(new RolesGuard(reflector));

  const configService = app.get(ConfigService);
  app.useGlobalInterceptors(new TimeoutInterceptor(configService));

  app.useGlobalFilters(new HttpExceptionFilter());

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  proxyInstagram(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Oriane Admin API')
    .setDescription('API documentation for the Oriane Admin API')
    .setVersion('0.1')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);

  SwaggerModule.setup(`${BASE_PATH}/docs`, app, document, {
    customSiteTitle: 'Oriane API Admin Docs',
    customfavIcon: '/public/favicon.ico',
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Application is running on: http://localhost:${port}`);
}

bootstrap().catch((err) => {
  const logger = new Logger('BootstrapError');
  logger.error(`Failed to bootstrap application: ${err}`, err.stack);
  process.exit(1);
});
