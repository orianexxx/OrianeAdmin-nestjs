import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { HandleSchedulerService } from 'src/tasks/handles/handle-scheduler.service';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('RunHandleScheduler');
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const handleSchedulerService = app.get(HandleSchedulerService);

    logger.log('⚙️  Manually running HandleScheduler...');
    await handleSchedulerService.run();
    logger.log('✅ HandleScheduler execution completed successfully.');
  } catch (error) {
    logger.error('❌ Error running HandleScheduler manually:', error.message);
  } finally {
    await app.close();
    logger.log('🔒 Application context closed.');
  }
}

bootstrap();
