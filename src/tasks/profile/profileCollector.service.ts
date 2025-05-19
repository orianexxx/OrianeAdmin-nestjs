import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HikerApiClientService } from '../../api/hiker-api-client/hikerApiClient.service';
import { SupabaseService } from '../../database/database.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ProfileCollectorService {
  private readonly logger = new Logger(ProfileCollectorService.name);

  constructor(
    private readonly hikerApiClient: HikerApiClientService,
    private readonly supabase: SupabaseService,
  ) {}

  async collectProfile(username: string): Promise<boolean> {
    this.logger.log(`Starting profile collection for ${username}`);

    try {
      const userProfileResponse =
        await this.hikerApiClient.getUserByUsername(username);

      const userProfile = userProfileResponse?.user;

      if (!userProfile) {
        throw new HttpException('User profile not found', HttpStatus.NOT_FOUND);
      }

      const profilePicUrl =
        userProfile.profile_pic_url_hd || userProfile.profile_pic_url;

      const { data: relatedUser, error: userError } = await this.supabase
        .getClient()
        .from('oriane_users')
        .select('id')
        .eq('username', username)
        .single();

      if (userError || !relatedUser) {
        throw new HttpException(
          `Related user not found for username: ${username}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const { error } = await this.supabase
        .getClient()
        .from('insta_profiles')
        .upsert(
          {
            id: uuidv4(),
            user_id: userProfile.pk,
            username: userProfile.username,
            full_name: userProfile.full_name,
            biography: userProfile.biography,
            followers_count: userProfile.follower_count,
            following_count: userProfile.following_count,
            media_count: userProfile.media_count,
            is_verified: userProfile.is_verified,
            is_private: userProfile.is_private,
            profile_pic: profilePicUrl,
            public_email: userProfile.public_email,
            external_url: userProfile.external_url,
            oriane_user_id: relatedUser.id,
            platform: 'Instagram',
          },
          { onConflict: 'username' },
        );

      if (error) {
        this.logger.error(
          `Error upserting profile for ${username}: ${error.message}`,
        );
        throw new HttpException(
          `Failed to save profile data`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      this.logger.log(
        `Profile for ${username} saved successfully in insta_profiles`,
      );

      return true;
    } catch (error) {
      if (error) {
        this.logger.error(`Error processing ${username}: ${error.message}`);
        return false;
      }
    }
  }
}
