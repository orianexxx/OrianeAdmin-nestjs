import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AwsService } from './aws.service';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: AwsService,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_CONTENT_URL');
        const service = new AwsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
  ],
  exports: [AwsService],
})
export class AwsModule {}
