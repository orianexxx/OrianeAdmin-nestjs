import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AI_SERVER } from 'src/main';
@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(private readonly httpService: HttpService) {
    // Inject any other dependencies (e.g., your database service) here
    const ENDPOINT = '/instagram/reels-video-comparator';
    
  }

  @Cron('*/10 * * * * *')
  async handleCron() {
    try {
      const url = `${AI_SERVER}/endpoint`;
      const response = await firstValueFrom(
        this.httpService.get(),
      );

      this.logger.log(
        `Cron executed, API response: ${JSON.stringify(response.data)}`,
      );
    } catch (error) {
      this.logger.error('Error in cron job', error);
    }
  }
}
