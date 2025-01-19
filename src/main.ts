import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { proxyInstagram } from './proxy';
import * as dotenv from 'dotenv';

dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  const CORS_FRONT = process.env.CORS_FRONT;
  const CORS_MC = process.env.CORS_MC;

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

  proxyInstagram(app);

  const config = new DocumentBuilder()
    .setTitle('Oriane API')
    .setDescription('API documentation for the Oriane platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Application is running on: http://localhost:${port}`);
}

bootstrap();
