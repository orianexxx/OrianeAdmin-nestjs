import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios'; // For API calls
import { firstValueFrom } from 'rxjs';

@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(private readonly httpService: HttpService) {
    // Inject any other dependencies (e.g., your database service) here
  }


  @Cron('*/10 * * * * *')
  async handleCron() {
    try {
      const response = await firstValueFrom(
        this.httpService.get('https://example.com/api/endpoint'),
      );

      this.logger.log(`Cron executed, API response: ${JSON.stringify(response.data)}`);

    } catch (error) {
      this.logger.error('Error in cron job', error);
    }
  }
}
