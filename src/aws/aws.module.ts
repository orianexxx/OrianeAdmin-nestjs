import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AwsSqsService } from './aws.sqs.service';
import { AwsS3Service } from './aws.s3.service';
import { AwsOsService } from './aws.os.service';
import { AwsCognitoService } from './aws.cognito.service';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: AwsSqsService,
      useFactory: async (configService: ConfigService) => {
        const queueUrl = configService.get<string>('AWS_SQS_CONTENT_URL');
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
  exports: [AwsSqsService, AwsS3Service, AwsOsService, AwsCognitoService],
})
export class AwsModule {}
