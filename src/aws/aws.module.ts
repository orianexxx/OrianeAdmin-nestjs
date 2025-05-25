import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AwsSqsService } from './aws.sqs.service';
import { AwsS3Service } from './aws.s3.service';
import { AwsOsService } from './aws.os.service';
import { AwsCognitoService } from './aws.cognito.service';

export const SQS_CONTENT_SERVICE = 'SQS_CONTENT_SERVICE';
export const SQS_SSCD_MODEL_SERVICE = 'SQS_SSCD_MODEL_SERVICE';
export const SQS_EMBEDDINGS_SERVICE = 'SQS_EMBEDDINGS_SERVICE';
export const SQS_FRAMES_SERVICE = 'SQS_FRAMES_SERVICE';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: SQS_CONTENT_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_CONTENT_URL');
        if (!queueUrl) throw new Error('Missing AWS_SQS_CONTENT_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_SSCD_MODEL_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SSCD_MODEL_URL');
        if (!queueUrl) throw new Error('Missing AWS_SSCD_MODEL_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_EMBEDDINGS_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_EMBEDDINGS_URL');
        if (!queueUrl) throw new Error('Missing AWS_SQS_EMBEDDINGS_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_FRAMES_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_FRAMES_URL');
        if (!queueUrl) throw new Error('Missing AWS_SQS_FRAMES_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    AwsS3Service,
    AwsOsService,
    AwsCognitoService,
  ],
  exports: [
    SQS_CONTENT_SERVICE,
    SQS_SSCD_MODEL_SERVICE,
    SQS_EMBEDDINGS_SERVICE,
    SQS_FRAMES_SERVICE,
    AwsS3Service,
    AwsOsService,
    AwsCognitoService,
  ],
})
export class AwsModule {}
