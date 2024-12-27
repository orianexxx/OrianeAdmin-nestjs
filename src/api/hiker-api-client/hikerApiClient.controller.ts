import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { HikerApiClientService } from 'src/api/hiker-api-client/hikerApiClient.service';

@ApiTags('Hiker API Client')
@Controller('tasks/hiker-api-client')
export class HikerController {
  constructor(private readonly hikerApiService: HikerApiClientService) {}

  @ApiOperation({
    summary: 'Retrieve user profile',
    description: 'Fetches the profile details of a user by their username.',
  })
  @ApiQuery({
    name: 'username',
    description: 'The username of the user whose profile is to be fetched.',
    required: true,
    example: 'example_user',
  })
  @ApiResponse({
    status: 200,
    description: 'User profile retrieved successfully.',
    schema: {
      example: {
        id: '12345',
        username: 'example_user',
        full_name: 'Example User',
        followers_count: 500,
        following_count: 200,
        bio: 'This is an example bio.',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or missing parameters.',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred while retrieving the user profile.',
  })
  @Get('profile')
  async getProfile(@Query('username') username: string) {
    return this.hikerApiService.getUserByUsername(username);
  }

  @ApiOperation({
    summary: 'Retrieve user media',
    description: 'Fetches the media content of a user by their user ID.',
  })
  @ApiQuery({
    name: 'userId',
    description: 'The ID of the user whose media content is to be fetched.',
    required: true,
    example: '12345',
  })
  @ApiQuery({
    name: 'amount',
    description: 'The number of media items to retrieve (optional).',
    required: false,
    example: 10,
  })
  @ApiResponse({
    status: 200,
    description: 'User media content retrieved successfully.',
    schema: {
      example: [
        {
          id: 'media1',
          caption: 'First media item.',
          media_type: 'image',
          media_url: 'https://example.com/media1.jpg',
          timestamp: '2023-12-01T12:00:00Z',
        },
        {
          id: 'media2',
          caption: 'Second media item.',
          media_type: 'video',
          media_url: 'https://example.com/media2.mp4',
          timestamp: '2023-12-02T15:30:00Z',
        },
      ],
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or missing parameters.',
  })
  @ApiResponse({
    status: 500,
    description: 'An error occurred while retrieving user media.',
  })
  @Get('medias')
  async getMedias(
    @Query('userId') userId: string,
    @Query('amount') amount?: number,
  ) {
    return this.hikerApiService.getUserMedias(userId, amount);
  }
}
