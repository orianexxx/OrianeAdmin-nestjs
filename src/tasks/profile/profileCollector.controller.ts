import { Controller, Post, Query, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { ProfileCollectorService } from './profileCollector.service';

@ApiTags('Profiles')
@Controller('profiles')
export class ProfileCollectorController {
  constructor(
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}

  @ApiOperation({
    summary: 'Collect profile data',
    description:
      'Collects profile data for the given username and creator status.',
  })
  @ApiQuery({
    name: 'username',
    description: 'The username of the profile to collect data for',
    required: true,
    example: 'example_user',
  })
  @ApiBody({
    description: 'Indicates whether the user is a creator or not',
    schema: {
      type: 'object',
      properties: {
        is_creator: {
          type: 'boolean',
          description: 'Indicates if the user is a creator',
          example: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Profile data collected successfully',
    schema: {
      example: {
        message: 'Profile collected successfully',
        data: { username: 'example_user', is_creator: true },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or missing parameters',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred during profile collection',
  })
  @Post('collect')
  async collectProfile(
    @Query('username') username: string,
    @Body('is_creator') isCreator: boolean,
  ) {
    return this.profileCollectorService.collectProfile(username, isCreator);
  }
}
