import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import axios from 'axios';
import { Request, Response } from 'express';
import * as dotenv from 'dotenv';

dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  app.enableCors({
    origin: (origin, callback) => {
      const allowedOrigins = [
        'https://oriane.netlify.app',
        'http://localhost:5173',
      ];
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        callback(null, true);
      } else {
        callback(new Error(`CORS policy does not allow origin: ${origin}`));
      }
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe());

  const expressApp = app.getHttpAdapter().getInstance();

  const config = new DocumentBuilder()
    .setTitle('Oriane API')
    .setDescription('API documentation for the Oriane platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  expressApp.get('/proxy', async (req: Request, res: Response) => {
    const url = decodeURIComponent(req.query.url as string);
    if (!url) {
      return res.status(400).send('No URL provided');
    }

    try {
      const response = await axios.get(url, {
        responseType: 'arraybuffer',
      });

      const contentType = response.headers['content-type'];
      if (!contentType) {
        throw new Error('Content-Type not found in response headers');
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      res.send(response.data);
    } catch (error) {
      console.error('Error fetching image:', error.message);
      res.status(500).send('Error fetching image');
    }
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  logger.log(`Application is running on: http://localhost:${port}`);
}

bootstrap();
