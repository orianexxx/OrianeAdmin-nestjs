import { Controller, Get, Param, Logger } from '@nestjs/common';
import { AcquisitionService } from './acquisition.service';

@Controller('acquisition')
export class AcquisitionController {
  private readonly logger = new Logger(AcquisitionController.name);

  constructor(private readonly acquisitionService: AcquisitionService) {}

  @Get('run-acquisition')
  async runAcquisition() {
    return await this.acquisitionService.runAcquisition();
  }

  @Get('run-acquisition/:username')
  async runAcquisitionByUsername(@Param('username') username: string) {
    return await this.acquisitionService.runAcquisitionByUsername(username);
  }

  @Get('progress')
  async getAcquisitionProgress() {
    return await this.acquisitionService.getAcquisitionProgress();
  }

  @Get('last-acquisition-timestamp')
  async getLastAcquisitionTimestamp() {
    return await this.acquisitionService.getLastAcquisitionTimestamp();
  }
}
