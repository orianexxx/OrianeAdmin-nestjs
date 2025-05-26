import {
  Controller,
  Post,
  Query,
  Logger,
  ValidationPipe,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ProfileCollectorService } from './profile-collector.service';
import { CollectProfileQueryDto } from './dto/profile-collector.dto';

@ApiTags('Tasks - Profile Collector')
@ApiBearerAuth()
@Controller('profiles')
export class ProfileCollectorController {
  private readonly logger = new Logger(ProfileCollectorController.name);

  constructor(
    private readonly profileCollectorService: ProfileCollectorService,
  ) {}

  @Post('collect')
  @ApiOperation({
    summary: 'Trigger profile collection for a specific username.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Profile collection successful.',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description:
      'User or profile not found by Hiker API or internal OrianeUser record missing.',
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'Internal server error during collection.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input (e.g., missing username).',
  })
  async collectUserProfile(
    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    queryDto: CollectProfileQueryDto,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(
      `Request to collect profile for username: ${queryDto.username}`,
    );

    const success = await this.profileCollectorService.collectProfile(
      queryDto.username,
    );

    if (success) {
      return {
        success: true,
        message: `Profile collection for '${queryDto.username}' completed successfully.`,
      };
    } else {
      return {
        success: false,
        message: `Profile collection for '${queryDto.username}' failed (see logs for details, though an exception should have been thrown).`,
      };
    }
  }
}
