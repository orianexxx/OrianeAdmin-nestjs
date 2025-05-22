import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  Logger,
  ConflictException, // Import ConflictException for specific error
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, DeepPartial } from 'typeorm'; // Added DeepPartial
import { InstaProfile } from '../../../entities/insta-profiles.entity'; // Adjust path

// For createProfile and updateProfile payloads
type InstaProfileCreationPayload = Partial<
  Omit<
    InstaProfile,
    'id' | 'createdAt' | 'updatedAt' | 'orianeUser' | 'contents'
  >
>;
type InstaProfileUpdatePayload = Partial<
  Omit<
    InstaProfile,
    'id' | 'createdAt' | 'updatedAt' | 'orianeUser' | 'contents' | 'username'
  >
>;

@Injectable()
export class InstaProfilesService {
  private readonly logger = new Logger(InstaProfilesService.name);

  constructor(
    @InjectRepository(InstaProfile)
    private readonly instaProfileRepository: Repository<InstaProfile>,
  ) {}

  async getAllProfiles(isCreator?: boolean): Promise<InstaProfile[]> {
    try {
      const whereConditions: FindOptionsWhere<InstaProfile> = {};
      if (isCreator !== undefined) {
        // Assuming InstaProfile has an 'isCreator' field.
        // If not, this filter is invalid or needs a join to OrianeUser.
        // (whereConditions as any).isCreator = isCreator; // Temporary cast if field is missing but you want to test logic
        this.logger.warn(
          "Filtering by 'isCreator' in getAllProfiles, ensure 'InstaProfile' entity has this field or use a join if it's on a related entity.",
        );
      }
      return await this.instaProfileRepository.find({ where: whereConditions });
    } catch (error: any) {
      this.logger.error(
        `Error fetching all profiles: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve profiles.');
    }
  }

  async getProfileByUsername(username: string): Promise<InstaProfile> {
    // Changed return type to non-nullable
    try {
      const profile = await this.instaProfileRepository.findOneBy({ username });
      if (!profile) {
        throw new NotFoundException(
          `Profile with username '${username}' not found.`,
        );
      }
      return profile;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      this.logger.error(
        `Error fetching profile by username ${username}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve profile by username.',
      );
    }
  }

  async getProfileById(id: string): Promise<InstaProfile> {
    // Changed return type to non-nullable
    try {
      const profile = await this.instaProfileRepository.findOneBy({ id });
      if (!profile) {
        throw new NotFoundException(`Profile with ID '${id}' not found.`);
      }
      return profile;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      this.logger.error(
        `Error fetching profile by ID ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve profile by ID.',
      );
    }
  }

  async createProfile(
    profileData: InstaProfileCreationPayload,
  ): Promise<InstaProfile> {
    try {
      // TypeORM's create method can take a DeepPartial.
      // Ensure profileData aligns with the fields of InstaProfile meant for creation.
      const newProfileEntity = this.instaProfileRepository.create(
        profileData as DeepPartial<InstaProfile>,
      );
      return await this.instaProfileRepository.save(newProfileEntity);
    } catch (error: any) {
      // Check for unique constraint violations (e.g., username)
      if (error.code === '23505') {
        // PostgreSQL unique_violation code
        this.logger.warn(
          `Attempted to create a profile with an already existing unique field (e.g. username): ${error.detail || error.message}`,
        );
        throw new ConflictException(
          'Profile with this username or other unique field already exists.',
        );
      }
      this.logger.error(
        `Error creating profile: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to create profile.');
    }
  }

  async updateProfile(
    id: string,
    profileUpdateData: InstaProfileUpdatePayload,
  ): Promise<InstaProfile> {
    const profileToUpdate = await this.instaProfileRepository.preload({
      id: id,
      ...profileUpdateData,
    });

    if (!profileToUpdate) {
      throw new NotFoundException(
        `Profile with ID '${id}' not found for update.`,
      );
    }

    try {
      return await this.instaProfileRepository.save(profileToUpdate);
    } catch (error: any) {
      if (error.code === '23505') {
        this.logger.warn(
          `Attempted to update profile ${id} with an already existing unique field: ${error.detail || error.message}`,
        );
        throw new ConflictException(
          'Cannot update profile, a unique field conflict occurred (e.g. username already taken).',
        );
      }
      this.logger.error(
        `Error updating profile ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to update profile.');
    }
  }

  async deleteProfile(id: string): Promise<void> {
    try {
      const result = await this.instaProfileRepository.delete(id);
      if (result.affected === 0) {
        throw new NotFoundException(
          `Profile with ID '${id}' not found for deletion.`,
        );
      }
    } catch (error: any) {
      this.logger.error(
        `Error deleting profile ${id}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to delete profile.');
    }
  }
}
