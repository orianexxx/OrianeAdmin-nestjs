import { Controller, Post, Body, Get, Patch } from '@nestjs/common';
import { HandleService } from 'src/api/handles/handle.service';

@Controller('api/handles')
export class HandleController {
  constructor(private readonly handleService: HandleService) {}

  @Post('add')
  async addHandle(
    @Body('username') username: string,
    @Body('checkFrequency') checkFrequency: number,
    @Body('priority') priority: string,
    @Body('environment') environment: string,
    @Body('is_creator') isCreator: boolean,
  ): Promise<any> {
    if (typeof isCreator !== 'boolean') {
      throw new Error('is_creator must be a boolean value');
    }

    return this.handleService.addHandle(
      username,
      checkFrequency,
      priority,
      environment,
      isCreator,
    );
  }

  @Patch('update')
  async updateHandle(
    @Body('currentUsername') currentUsername: string,
    @Body('updates')
    updates: {
      username?: string;
      checkFrequency?: number;
      priority?: string;
      isCreator?: boolean;
      account_status?: string;
    },
  ): Promise<any> {
    console.log('Username actual recibido:', currentUsername);
    console.log('Actualizaciones recibidas:', updates);
    return this.handleService.updateHandle(currentUsername, updates);
  }

  @Patch('deactivate')
  async deactivateHandle(
    @Body('id') id: string,
    @Body('is_deactivated') isDeactivated: boolean,
  ): Promise<any> {
    return this.handleService.deactivateUserHandle(id, isDeactivated);
  }

  @Get('list')
  async listHandles(): Promise<any[]> {
    return this.handleService.listHandles();
  }
}
