import { Controller, Get, Param, Logger } from '@nestjs/common'; // Added Post for run-acquisition if it modifies state
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AcquisitionService } from './acquisition.service';

@ApiTags('Acquisition') // English tag
@Controller('acquisition')
export class AcquisitionController {
  private readonly logger = new Logger(AcquisitionController.name);

  constructor(private readonly acquisitionService: AcquisitionService) {}

  // TODO: It's generally better for operations that trigger a process and modify state
  // to be POST rather than GET, even if they don't take a body.
  // However, I will keep GET to match your original structure for now.
  // Consider changing to @Post() if appropriate for your API design.
  @Get('run-acquisition')
  @ApiOperation({ summary: 'Trigger the main user acquisition process' })
  @ApiResponse({
    status: 200,
    description: 'Acquisition process finished, returns run statistics.',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error during acquisition.',
  })
  async runAcquisition() {
    this.logger.log('Received request to run main acquisition process.');
    return await this.acquisitionService.runAcquisition();
  }

  // TODO: Similarly, this could be a POST request.
  @Get('run-acquisition/:username')
  @ApiOperation({
    summary: 'Trigger acquisition process for a specific username',
  })
  @ApiParam({
    name: 'username',
    description: 'The username to process',
    type: String,
  }) // English description
  @ApiResponse({ status: 200, description: 'Acquisition for user triggered.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async runAcquisitionByUsername(@Param('username') username: string) {
    this.logger.log(
      `Received request to run acquisition for username: ${username}`,
    );
    return await this.acquisitionService.runAcquisitionByUsername(username);
  }

  @Get('progress')
  @ApiOperation({
    summary: 'Get the current progress of the acquisition process',
  })
  @ApiResponse({
    status: 200,
    description: 'Current acquisition progress statistics.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getAcquisitionProgress() {
    this.logger.log('Received request to get acquisition progress.');
    return await this.acquisitionService.getAcquisitionProgress();
  }

  @Get('last-acquisition-timestamp')
  @ApiOperation({
    summary: 'Get the timestamp of the last completed acquisition run',
  })
  @ApiResponse({
    status: 200,
    description: 'Timestamp of the last acquisition or null.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async getLastAcquisitionTimestamp() {
    this.logger.log('Received request for last acquisition timestamp.');
    return await this.acquisitionService.getLastAcquisitionTimestamp();
  }
}
