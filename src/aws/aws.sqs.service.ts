import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SQSClient,
  SendMessageCommand,
  SendMessageBatchCommand,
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
    this.logger.log(`SQS Queue URL: ${this.queueUrl}`);
    this.logger.log(`AWS Region: ${region}`);
  }

  async sendMessage(messageBody: any): Promise<void> {
    this.logger.log(
      `Attempting to send message to SQS queue: ${this.queueUrl}`,
    );
    this.logger.log(`Message body: ${JSON.stringify(messageBody, null, 2)}`);

    const command = new SendMessageCommand({
      QueueUrl: this.queueUrl,
      MessageBody: JSON.stringify(messageBody),
    });
    try {
      const result = await this.sqsClient.send(command);
      this.logger.log(
        `Successfully sent message to SQS. MessageId: ${result.MessageId}`,
      );
    } catch (error) {
      this.logger.error('Error sending message to SQS:', error);
      console.error('Error sending message to SQS:', error);
      console.error('SQS Queue URL:', this.queueUrl);
      console.error('Error details:', JSON.stringify(error, null, 2));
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

  /**
   * Send multiple messages to SQS in batches
   * @param messages Array of message bodies to send
   * @param batchSize Maximum number of messages per batch (default: 10, max: 10 - AWS SQS limit)
   * @returns Promise with success and error counts
   */
  async sendMessageBatch(
    messages: any[],
    batchSize: number = 10, // AWS SQS maximum batch size
  ): Promise<{ success: number; errors: number; failedMessages: any[] }> {
    if (messages.length === 0) {
      return { success: 0, errors: 0, failedMessages: [] };
    }

    // SQS batch limit is 10 messages per batch
    const maxBatchSize = Math.min(batchSize, 10);
    const batches: any[][] = [];

    // Split messages into batches
    for (let i = 0; i < messages.length; i += maxBatchSize) {
      batches.push(messages.slice(i, i + maxBatchSize));
    }

    let totalSuccess = 0;
    let totalErrors = 0;
    const failedMessages: any[] = [];

    this.logger.log(
      `Sending ${messages.length} messages in ${batches.length} batches`,
    );

    // Process each batch
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];

      try {
        const entries = batch.map((message, index) => ({
          Id: `${batchIndex}-${index}`,
          MessageBody: JSON.stringify(message),
        }));

        const command = new SendMessageBatchCommand({
          QueueUrl: this.queueUrl,
          Entries: entries,
        });

        const response = await this.sqsClient.send(command);

        // Count successful messages
        const successful = response.Successful?.length || 0;
        const failed = response.Failed?.length || 0;

        totalSuccess += successful;
        totalErrors += failed;

        // Log failed messages for debugging
        if (failed > 0 && response.Failed) {
          this.logger.warn(
            `Batch ${batchIndex} had ${failed} failed messages:`,
            response.Failed,
          );
          response.Failed.forEach((failedEntry) => {
            const originalIndex = parseInt(
              failedEntry.Id?.split('-')[1] || '0',
            );
            failedMessages.push(batch[originalIndex]);
          });
        }

        this.logger.debug(
          `Batch ${batchIndex + 1}/${batches.length}: ${successful} sent, ${failed} failed`,
        );
      } catch (error) {
        this.logger.error(`Error sending batch ${batchIndex}:`, error);
        totalErrors += batch.length;
        failedMessages.push(...batch);
      }
    }

    this.logger.log(
      `Batch send completed: ${totalSuccess} successful, ${totalErrors} failed`,
    );

    return {
      success: totalSuccess,
      errors: totalErrors,
      failedMessages,
    };
  }
}
