import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { proxyInstagram } from './proxy';
import * as dotenv from 'dotenv';
import * as crypto from 'crypto';
import * as express from 'express';

dotenv.config();

if (!globalThis.crypto) {
  globalThis.crypto = crypto.webcrypto as unknown as Crypto;
}

export const AI_SERVER = process.env.AI_SERVER || '';
export const AI_SERVER_USER = process.env.AI_SERVER_USER || '';
export const AI_SERVER_PASS = process.env.AI_SERVER_PASS || '';
export const BASE_PATH = process.env.BASE_PATH || '/';
const CORS_FRONT = process.env.CORS_FRONT || 'http://localhost:3000';
const CORS_MC = process.env.CORS_MC || 'https://manychat.com';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  
  app.setGlobalPrefix(BASE_PATH.replace(/\/$/, ''));

  app.enableCors({
    origin: (origin, callback) => {
      const allowedOrigins = [CORS_FRONT];
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        callback(null, true);
      } else {
        callback(new Error(`CORS policy does not allow origin: ${origin}`));
      }
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.enableCors({
    origin: [CORS_MC],
    methods: 'GET,POST',
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe());

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  proxyInstagram(app);

  const config = new DocumentBuilder()
    .setTitle('Oriane Admin API')
    .setDescription('API documentation for the Oriane Admin API')
    .setVersion('0.1')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(`${BASE_PATH}/docs`, app, document, {
    customSiteTitle: 'Oriane API Admin Docs',
    customfavIcon: '/public/favicon.ico',
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Application is running on: http://localhost:${port}`);
}

bootstrap();
