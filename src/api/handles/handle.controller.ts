import {
  Controller,
  Post,
  Body,
  Get,
  Patch,
  Delete,
  Query,
} from '@nestjs/common';
import { HandleService } from 'src/api/handles/handle.service';

@Controller('handles')
export class HandleController {
  constructor(private readonly handleService: HandleService) {}

  @Post('add')
  async addHandle(
    @Body('username') username: string,
    @Body('checkFrequency') checkFrequency: number,
    @Body('priority') priority: string,
    @Body('environment') environment: string,
  ) {
    return this.handleService.addHandle(
      username,
      checkFrequency,
      priority,
      environment,
    );
  }

  @Patch('update')
  async updateHandle(
    @Body('username') username: string,
    @Body('environment') environment: string,
    @Body('checkFrequency') checkFrequency?: number,
    @Body('priority') priority?: string,
  ) {
    return this.handleService.updateHandle(
      username,
      environment,
      checkFrequency,
      priority,
    );
  }

  @Delete('delete')
  async deleteHandle(
    @Body('username') username: string,
    @Body('environment') environment: string,
  ) {
    return this.handleService.deleteHandle(username, environment);
  }

  @Get('list')
  async listHandles(@Query('environment') environment: string) {
    return this.handleService.listHandles(environment);
  }
}
