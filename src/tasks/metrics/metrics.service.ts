import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);

  emitMetric(metricName: string, value: number): void {
    this.logger.log(`Metric emitted - ${metricName}: ${value}`);
  }
}
