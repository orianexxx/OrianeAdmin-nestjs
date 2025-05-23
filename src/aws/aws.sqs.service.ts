import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} from '@aws-sdk/client-sqs';

const MAX_SOCKETS = 300; // default 50
const SOCKETS_TIMEOUT = 30000; // ms

@Injectable()
export class AwsSqsService implements OnModuleInit {
  private sqsClient: SQSClient;
  private queueUrl: string;
  private readonly logger = new Logger(AwsSqsService.name);

  constructor(
    private configService: ConfigService,
    queueUrl: string,
  ) {
    this.queueUrl = queueUrl;
  }

  async onModuleInit() {
    const region = this.configService.get<string>('AWS_REGION');
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>(
      'AWS_SECRET_ACCESS_KEY',
    );
    if (!region || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'Missing required AWS configuration. Please check your environment variables.',
      );
    }
    this.sqsClient = new SQSClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      requestHandler: {
        httpsAgent: { maxSockets: MAX_SOCKETS },
        socketAcquisitionTimeout: SOCKETS_TIMEOUT,
      },
    });
    this.logger.log('AWS SQS client initialized successfully');
  }

  async sendMessage(messageBody: any): Promise<void> {
    const command = new SendMessageCommand({
      QueueUrl: this.queueUrl,
      MessageBody: JSON.stringify(messageBody),
    });
    try {
      await this.sqsClient.send(command);
    } catch (error) {
      console.error('Error sending message to SQS:', error);
      throw error;
    }
  }

  async receiveMessages(maxNumberOfMessages: number = 10): Promise<any[]> {
    const command = new ReceiveMessageCommand({
      QueueUrl: this.queueUrl,
      MaxNumberOfMessages: maxNumberOfMessages,
    });
    try {
      const response = await this.sqsClient.send(command);
      return response.Messages || [];
    } catch (error) {
      console.error('Error receiving messages from SQS:', error);
      throw error;
    }
  }

  async deleteMessage(receiptHandle: string): Promise<void> {
    const command = new DeleteMessageCommand({
      QueueUrl: this.queueUrl,
      ReceiptHandle: receiptHandle,
    });
    try {
      await this.sqsClient.send(command);
    } catch (error) {
      console.error('Error deleting message from SQS:', error);
      throw error;
    }
  }
}
