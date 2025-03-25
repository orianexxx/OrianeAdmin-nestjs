import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'stream';

@Injectable()
export class AwsS3Service implements OnModuleInit {
  private s3Client: S3Client;
  private readonly logger = new Logger(AwsS3Service.name);

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    const region = this.configService.get<string>('AWS_REGION');
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY');

    if (!region || !accessKeyId || !secretAccessKey) {
      throw new Error('Missing required AWS configuration. Please check your environment variables.');
    }

    this.s3Client = new S3Client({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
    this.logger.log('AWS S3 client initialized successfully');
  }

  /**
   * Helper function to convert a Readable stream to a Buffer.
   */
  private async streamToBuffer(stream: Readable): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: any[] = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  /**
   * Downloads a video from S3.
   *
   * S3 key pattern: <platform>/<code>/video.<extension>
   * 
   * @param platform - The platform (e.g., 'instagram', 'tiktok').
   * @param code - The code (or shortcode) identifier.
   * @param extension - The video extension (default is 'mp4').
   * @returns A Promise resolving with the video as a Buffer.
   */
  async downloadVideoFromS3(platform: string, code: string, extension: string = 'mp4'): Promise<Buffer> {
    const key = `${platform}/${code}/video.${extension}`;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    if (!bucket) {
      throw new Error('Missing AWS_S3_BUCKET configuration.');
    }
    try {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      });
      const response = await this.s3Client.send(command);
      const stream = response.Body as Readable;
      this.logger.log(`Successfully downloaded video from S3: ${key}`);
      return await this.streamToBuffer(stream);
    } catch (error) {
      this.logger.error(`Error downloading video from S3: ${key}`, error);
      throw error;
    }
  }

  /**
   * Downloads an image from S3.
   *
   * S3 key pattern: <platform>/<code>/image.<extension>
   * 
   * @param platform - The platform (e.g., 'instagram', 'tiktok').
   * @param code - The code (or shortcode) identifier.
   * @param extension - The image extension (default is 'jpg').
   * @returns A Promise resolving with the image as a Buffer.
   */
  async downloadImageFromS3(platform: string, code: string, extension: string = 'jpg'): Promise<Buffer> {
    const key = `${platform}/${code}/image.${extension}`;
    const bucket = this.configService.get<string>('AWS_S3_BUCKET');
    if (!bucket) {
      throw new Error('Missing AWS_S3_BUCKET configuration.');
    }
    try {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      });
      const response = await this.s3Client.send(command);
      const stream = response.Body as Readable;
      this.logger.log(`Successfully downloaded image from S3: ${key}`);
      return await this.streamToBuffer(stream);
    } catch (error) {
      this.logger.error(`Error downloading image from S3: ${key}`, error);
      throw error;
    }
  }
}
