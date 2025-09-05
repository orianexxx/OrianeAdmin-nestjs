import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AwsSqsService } from './aws.sqs.service';
import { AwsS3Service } from './aws.s3.service';
import { AwsOsService } from './aws.os.service';
import { AwsCognitoService } from './aws.cognito.service';

export const SQS_CONTENT_SERVICE = 'SQS_CONTENT_SERVICE';
export const SQS_SSCD_MODEL_SERVICE = 'SQS_SSCD_MODEL_SERVICE';
export const SQS_INSTAGRAM_HANDLES_SERVICE = 'SQS_INSTAGRAM_HANDLES_SERVICE';
export const SQS_INSTAGRAM_ACQUISITION_SERVICE =
  'SQS_INSTAGRAM_ACQUISITION_SERVICE';
export const SQS_INSTAGRAM_CONTENT_SERVICE = 'SQS_INSTAGRAM_CONTENT_SERVICE';
export const SQS_SEARCH_ACCOUNTS_SERVICE = 'SQS_SEARCH_ACCOUNTS_SERVICE';

const getSqsUrl = (configService: ConfigService, envVar: string) => {
  const queue = configService.get<string>(envVar);
  if (!queue) throw new Error(`Missing ${envVar}`);
  const region = configService.get<string>('AWS_REGION');
  if (!region) throw new Error('Missing AWS_REGION');
  const account = configService.get<string>('AWS_ACCOUNT');
  if (!account) throw new Error('Missing AWS_ACCOUNT');
  const queueUrl = `https://sqs.${region}.amazonaws.com/${account}/${queue}`;
  return queueUrl;
};

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: SQS_CONTENT_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>(
          'AWS_SQS_INSTA_CONTENT_COLLECTOR_URL',
        );
        if (!queueUrl)
          throw new Error('Missing AWS_SQS_INSTA_CONTENT_COLLECTOR_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_SSCD_MODEL_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_SSCD_MODEL_URL');
        if (!queueUrl) throw new Error('Missing AWS_SQS_SSCD_MODEL_URL');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_INSTAGRAM_HANDLES_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = getSqsUrl(configService, 'ORN_SQS_INSTAGRAM_HANDLES');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_INSTAGRAM_ACQUISITION_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = getSqsUrl(
          configService,
          'ORN_SQS_INSTAGRAM_ACQUISITION',
        );
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_INSTAGRAM_CONTENT_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = getSqsUrl(configService, 'ORN_SQS_INSTAGRAM_CONTENT');
        const service = new AwsSqsService(configService, queueUrl);
        await service.onModuleInit();
        return service;
      },
      inject: [ConfigService],
    },
    {
      provide: SQS_SEARCH_ACCOUNTS_SERVICE,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = getSqsUrl(configService, 'ORN_SQS_SEARCH_ACCOUNTS');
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
    SQS_INSTAGRAM_ACQUISITION_SERVICE,
    SQS_INSTAGRAM_CONTENT_SERVICE,
    SQS_INSTAGRAM_HANDLES_SERVICE,
    SQS_SEARCH_ACCOUNTS_SERVICE,
    AwsS3Service,
    AwsOsService,
    AwsCognitoService,
  ],
})
export class AwsModule {}
