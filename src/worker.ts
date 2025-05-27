import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const appContext = await NestFactory.createApplicationContext(AppModule);
  console.log('Worker started – processing Bull jobs.');
  return appContext;
}
bootstrap();
