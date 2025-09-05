import {
  Injectable,
  HttpException,
  Logger,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HikerApiClientService } from '../../../api/hiker-api-client/hiker-api-client.service';
import { InstaProfile } from '../../../entities/insta-profiles.entity';
import { OrianeUser } from '../../../entities/oriane-user.entity';

@Injectable()
export class ProfileCollectorService {
  private readonly logger = new Logger(ProfileCollectorService.name);

  constructor(
    private readonly hikerApiClient: HikerApiClientService,
    @InjectRepository(InstaProfile)
    private readonly instaProfileRepository: Repository<InstaProfile>,
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
  ) {}

  async collectProfile(username: string): Promise<boolean> {
    this.logger.log(`Starting profile collection for username: ${username}`);

    try {
      const hikerProfileResponse =
        await this.hikerApiClient.getUserByUsername(username);
      const externalUserProfile = hikerProfileResponse?.user;

      if (!externalUserProfile) {
        this.logger.warn(
          `Hiker API did not return a user profile for username: ${username}`,
        );
        throw new NotFoundException(
          `User profile not found via Hiker API for username: ${username}`,
        );
      }

      const relatedOrianeUser = await this.orianeUserRepository.findOne({
        where: { username: username },
        select: ['id'],
      });

      if (!relatedOrianeUser) {
        this.logger.warn(
          `No corresponding OrianeUser found for username: ${username} to link InstaProfile.`,
        );
        throw new NotFoundException(
          `Related OrianeUser (internal record) not found for username: ${username}. Cannot save InstaProfile.`,
        );
      }

      const profilePicUrl =
        externalUserProfile.profile_pic_url_hd ||
        externalUserProfile.profile_pic_url;

      const profilePayload: Partial<InstaProfile> = {
        userId: externalUserProfile.pk,
        username: externalUserProfile.username,
        fullName: externalUserProfile.full_name,
        biography: externalUserProfile.biography,
        followersCount: externalUserProfile.follower_count,
        followingCount: externalUserProfile.following_count,
        mediaCount: externalUserProfile.media_count,
        isVerified: externalUserProfile.is_verified,
        isPrivate: externalUserProfile.is_private,
        profilePic: profilePicUrl,
        publicEmail: externalUserProfile.public_email,
        externalUrl: externalUserProfile.external_url,
        orianeUserId: relatedOrianeUser.id,
        platform: 'Instagram',
        accountType: externalUserProfile.account_type,
        isBusinessAccount: externalUserProfile.is_business,
        category: externalUserProfile.category,
        averageLikes: externalUserProfile.average_like_count,
        averageComments: externalUserProfile.average_comment_count,
        lastUpdated: new Date(),
      };

      Object.keys(profilePayload).forEach(
        (key) =>
          (profilePayload as any)[key] === undefined &&
          delete (profilePayload as any)[key],
      );

      await this.instaProfileRepository.upsert(profilePayload as any, {
        conflictPaths: ['userId'],
        skipUpdateIfNoValuesChanged: true,
      });

      this.logger.log(
        `Profile for ${username} (Insta User ID: ${externalUserProfile.pk}) saved/updated successfully in insta_profiles.`,
      );
      return true;
    } catch (error: any) {
      this.logger.error(
        `Error collecting profile for ${username}: ${error.message}`,
        error.stack,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Failed to process profile for ${username}: ${error.message}`,
      );
    }
  }
}
