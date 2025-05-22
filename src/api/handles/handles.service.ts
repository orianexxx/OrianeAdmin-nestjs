// src/modules/handles/handles.service.ts (Adjust path as necessary)
import {
  Injectable,
  Logger,
  InternalServerErrorException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Not, IsNull } from 'typeorm'; // Added Not
import { Repository } from 'typeorm'; // Added Brackets
import * as Papa from 'papaparse';
import {
  OrianeUser,
  AccountStatus,
  UserPriority,
} from '../../entities/oriane-user.entity'; // Adjust path
import { InstaProfile } from '../../entities/insta-profiles.entity'; // Adjust path
import { InstaContent } from '../../entities/content.entity';
import { applyTypeOrmFilters } from 'src/filters/typeorm.filter';
import { type ApiFilter } from '../../utils/api';

@Injectable()
export class HandlesService {
  private readonly logger = new Logger(HandlesService.name);

  constructor(
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
    @InjectRepository(InstaProfile)
    private readonly instaProfileRepository: Repository<InstaProfile>,
    @InjectRepository(InstaContent)
    private readonly instaContentRepository: Repository<InstaContent>,
  ) {}

  private getNextMonthStart(): Date {
    // Return Date object
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }

  async uploadCSV(
    file: Express.Multer.File,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(
      `Received file in service: ${file ? file.originalname : 'No file'}`,
    );
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    this.logger.log(
      `Processing file: ${file.originalname}, size: ${file.size} bytes.`,
    );
    const fileContent = file.buffer.toString('utf-8');

    return new Promise((resolve, reject) => {
      Papa.parse<string[]>(fileContent, {
        header: false,
        skipEmptyLines: true,
        complete: async (result) => {
          this.logger.log(
            `CSV parsed successfully. Rows found: ${result.data.length}`,
          );
          const usernames = result.data
            .flat()
            .map(String)
            .filter((u) => u.trim() !== ''); // Flatten and ensure strings
          this.logger.log(`Extracted usernames: ${usernames.join(', ')}`);

          // Process in background (non-blocking for the HTTP response)
          setImmediate(() => {
            this.processUsernamesInBackground(usernames);
          });

          resolve({
            success: true,
            message: `CSV received with ${usernames.length} usernames. Processing started in background.`,
          });
        },
        error: (err: any) => {
          // Added type for err
          this.logger.error(`Error parsing CSV: ${err.message}`);
          reject(
            new InternalServerErrorException(
              `Error parsing CSV: ${err.message}`,
            ),
          );
        },
      });
    });
  }

  // Renamed to distinguish from direct call path
  async processUsernamesInBackground(usernames: string[]): Promise<void> {
    this.logger.log(
      `Starting background processing for ${usernames.length} usernames.`,
    );
    let successCount = 0;
    let errorCount = 0;

    for (const username of usernames) {
      try {
        this.logger.log(`Background processing username: ${username}`);
        // Assuming addWatchedHandle creates if not exists, or updates.
        // The original addWatchedHandle threw ConflictException.
        // For batch processing, we might want to skip if exists or update.
        // Let's use a try-catch for each to not stop the whole batch.
        const existingUser = await this.orianeUserRepository.findOneBy({
          username,
        });
        if (existingUser) {
          if (!existingUser.isWatched) {
            // Only update if not already watched
            existingUser.isWatched = true;
            // Potentially update other fields like nextCheckAt
            await this.orianeUserRepository.save(existingUser);
            this.logger.log(
              `Username ${username} already existed, marked as watched.`,
            );
          } else {
            this.logger.log(
              `Username ${username} already exists and is watched. Skipping.`,
            );
          }
        } else {
          await this.addWatchedHandleInternal(username); // Use internal version that creates
        }
        successCount++;
        this.logger.log(
          `Successfully processed/verified username from CSV: ${username}`,
        );
      } catch (error: any) {
        errorCount++;
        this.logger.error(
          `Error background processing ${username} from CSV: ${error.message || error}`,
        );
      }
    }
    this.logger.log(
      `Finished background processing all usernames from CSV. Success: ${successCount}, Errors: ${errorCount}.`,
    );
  }

  // Internal method for adding, used by CSV processing to avoid throwing conflict for existing
  private async addWatchedHandleInternal(
    username: string,
  ): Promise<OrianeUser> {
    const payload: Partial<OrianeUser> = {
      username,
      checkFrequency: 43200,
      priority: 'medium' as UserPriority,
      isWatched: true,
      isDeactivated: false,
      stateError: false,
      accountStatus: 'Pending' as AccountStatus,
      errorMessage: null,
      environment: 'dev', // Default, consider making this configurable
      lastChecked: null,
      lastCursor: null,
      nextCheckAt: this.getNextMonthStart(), // Or getNextMonthStart() or based on priority
      createdAt: new Date(),
      firstFetched: null,
    };
    const newUser = this.orianeUserRepository.create(payload);
    return this.orianeUserRepository.save(newUser);
  }

  async addUser(
    username: string,
    priority: string,
    environment: string,
  ): Promise<{ message: string; data: OrianeUser }> {
    this.logger.log(
      `Adding handle: ${username}, Priority: ${priority}, Env: ${environment}`,
    );
    if (!username) {
      throw new BadRequestException('Username is required.');
    }
    if (!['low', 'medium', 'high'].includes(priority.toLowerCase())) {
      throw new BadRequestException(
        "Invalid priority value. Must be 'low', 'medium', or 'high'.",
      );
    }

    const existingUser = await this.orianeUserRepository.findOneBy({
      username,
    });
    if (existingUser) {
      this.logger.warn(`Username '${username}' already exists.`);
      throw new ConflictException(
        `The username '${username}' already exists in the database.`,
      );
    }

    const payload: Partial<OrianeUser> = {
      username,
      checkFrequency: 43200, // Default or based on priority
      priority: priority.toLowerCase() as UserPriority,
      isCreator: true, // Specific to this addUser method
      isWatched: false, // Default for addUser, can be updated later
      isDeactivated: false,
      stateError: false,
      accountStatus: 'Pending' as AccountStatus,
      errorMessage: null,
      environment,
      lastChecked: null,
      lastCursor: null,
      nextCheckAt: new Date(), // Or based on some logic
      // createdAt will be set by @CreateDateColumn
      firstFetched: null,
    };

    try {
      const newUser = this.orianeUserRepository.create(payload);
      const savedUser = await this.orianeUserRepository.save(newUser);
      this.logger.log(
        `User '${username}' added. Profile collection will be scheduled.`,
      );
      return {
        message: `User '${username}' has been successfully added. Profile collection will be scheduled.`,
        data: savedUser,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to save handle '${username}': ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Failed to save handle: ${error.message}`,
      );
    }
  }

  // This was used by CSV upload, assumes it creates a "watched" user
  async addWatchedHandle(
    username: string,
  ): Promise<{ message: string; data: OrianeUser }> {
    if (!username) {
      throw new BadRequestException('Username is required.');
    }
    const existingUser = await this.orianeUserRepository.findOneBy({
      username,
    });
    if (existingUser) {
      this.logger.warn(`Username '${username}' already exists.`);
      // If it exists, should we update it to be watched, or throw conflict?
      // Original threw Conflict. Let's stick to that for this public method.
      // For CSV, processUsernamesInBackground handles updates/skips.
      throw new ConflictException(
        `The username '${username}' already exists in the database.`,
      );
    }

    const savedUser = await this.addWatchedHandleInternal(username); // Use the internal creator
    this.logger.log(
      `Watched user '${username}' added. Profile collection will be scheduled.`,
    );
    return {
      message: `Watched user '${username}' has been successfully added. Profile collection will be scheduled.`,
      data: savedUser,
    };
  }

  async updateHandle(
    username: string,
    updates: Partial<
      Pick<OrianeUser, 'username' | 'priority' | 'isCreator' | 'isWatched'>
    >, // More specific type
  ): Promise<{ message: string; updatedUser: OrianeUser }> {
    const userToUpdate = await this.orianeUserRepository.findOneBy({
      username,
    });
    if (!userToUpdate) {
      throw new NotFoundException(`User with username ${username} not found.`);
    }

    // Delete associated profile in insta_profiles
    try {
      // Assuming instaProfileRepository's primary key is 'username' or it can delete by username
      const deleteResult = await this.instaProfileRepository.delete({
        username,
      });
      this.logger.log(
        `Deleted ${deleteResult.affected} rows from insta_profiles for username ${username}.`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to delete associated profile in insta_profiles for ${username}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Failed to delete associated profile: ${error.message}`,
      );
    }

    // Apply updates
    const updatedDataPayload: Partial<OrianeUser> = {
      ...updates,
      stateError: false, // Reset error state on update
      errorMessage: null,
    };

    this.orianeUserRepository.merge(userToUpdate, updatedDataPayload);

    try {
      const updatedUser = await this.orianeUserRepository.save(userToUpdate);
      return {
        message: 'User updated successfully.',
        updatedUser,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to update user ${username}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Failed to update user: ${error.message}`,
      );
    }
  }

  // Assuming oriane_users has a UUID 'id' as PK for these methods,
  // but your entity uses 'username' as PK. This needs reconciliation.
  // If 'username' is the PK, these should take 'username'.
  // For now, I will assume 'username' IS the PK and adapt.
  async deactivateHandle(username: string): Promise<OrianeUser> {
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(`User with username ${username} not found.`);
    }
    user.isDeactivated = true;
    user.nextCheckAt = null;
    user.lastCursor = new Date(); // Or null if that's the logic for deactivation
    try {
      return await this.orianeUserRepository.save(user);
    } catch (error: any) {
      this.logger.error(
        `Failed to deactivate handle ${username}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to deactivate handle.');
    }
  }

  async activateHandle(username: string): Promise<OrianeUser> {
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(`User with username ${username} not found.`);
    }
    user.isDeactivated = false;
    user.nextCheckAt = this.getNextMonthStart();
    user.lastCursor = null;
    try {
      return await this.orianeUserRepository.save(user);
    } catch (error: any) {
      this.logger.error(
        `Failed to activate handle ${username}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to activate handle.');
    }
  }

  async getHandleByUsername(username: string): Promise<OrianeUser> {
    // Return type OrianeUser
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(
        `User with username '${username}' not found.`,
      );
    }
    return user;
  }

  async getHandles(
    // Renamed from getHandle for plurality
    environment: string,
    user_type: 'users' | 'watched', // 'users' likely means 'isCreator', 'watched' means 'isWatched'
    offset: number,
    limit: number,
    search?: string,
    filters?: ApiFilter[], // Placeholder for filter logic
  ): Promise<{ data: OrianeUser[]; total: number }> {
    const entityAlias = 'orianeUser';
    const queryBuilder =
      this.orianeUserRepository.createQueryBuilder(entityAlias);

    queryBuilder.where(`${entityAlias}.environment = :environment`, {
      environment,
    });

    if (user_type === 'users') {
      queryBuilder.andWhere(`${entityAlias}.isCreator = :isCreator`, {
        isCreator: true,
      });
    } else if (user_type === 'watched') {
      queryBuilder.andWhere(`${entityAlias}.isWatched = :isWatched`, {
        isWatched: true,
      });
    }

    if (search) {
      queryBuilder.andWhere(`${entityAlias}.username ILIKE :search`, {
        search: `%${search}%`,
      });
    }

    // Apply custom filters (needs implementation based on ApiFilter structure)
    applyTypeOrmFilters(queryBuilder, entityAlias, filters); // This function needs to be implemented correctly for TypeORM

    try {
      const [data, total] = await queryBuilder
        .orderBy('orianeUser.createdAt', 'DESC') // Example order
        .skip(offset)
        .take(limit)
        .getManyAndCount();
      return { data, total };
    } catch (error: any) {
      this.logger.error(
        `Error fetching handles: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to retrieve handles.');
    }
  }

  async getVideoCodesByUsername(
    user_type: 'users' | 'watched',
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{
    data: { username: string; video_codes: string[] }[];
    total: number;
  }> {
    // This method queried 'protected_content' or 'watched_content'.
    // We'll assume these map to InstaContent with isMonitored or isWatched flags.
    const whereConditions: FindOptionsWhere<InstaContent> = {};
    if (user_type === 'users') {
      // Assuming 'users' (creators) means their content is monitored
      whereConditions.isMonitored = true;
    } else if (user_type === 'watched') {
      whereConditions.isWatched = true;
    }

    const queryBuilder = this.instaContentRepository
      .createQueryBuilder('content')
      .select(['content.username AS username', 'content.code AS code']) // Select id if needed by original reduce logic
      .where(whereConditions);

    if (search) {
      queryBuilder.andWhere('content.username ILIKE :search', {
        search: `%${search}%`,
      });
    }

    // Count total distinct usernames matching criteria for pagination of groups
    const distinctUsernamesQb = this.instaContentRepository
      .createQueryBuilder('content')
      .select('DISTINCT content.username', 'username')
      .where(whereConditions);
    if (search) {
      distinctUsernamesQb.andWhere('content.username ILIKE :search', {
        search: `%${search}%`,
      });
    }
    const totalUsernameGroups = await distinctUsernamesQb.getCount(); // Counts distinct usernames

    // Get usernames for the current page
    const pagedUsernamesResult = await distinctUsernamesQb
      .orderBy('username', 'ASC')
      .skip(offset) // Offset for groups of usernames
      .limit(limit) // Limit for groups of usernames
      .getRawMany();

    const pagedUsernames = pagedUsernamesResult.map((u) => u.username);

    if (pagedUsernames.length === 0) {
      return { data: [], total: totalUsernameGroups };
    }

    // Get all videos for the paged usernames
    const videosData = await this.instaContentRepository.find({
      select: ['username', 'code'], // Removed 'id', 'isExtracted' as they are not in the final reduced structure
      where: {
        ...whereConditions,
        username: In(pagedUsernames),
      },
      order: { username: 'ASC', createdAt: 'DESC' }, // Example order
    });

    const groupedVideos: Record<
      string,
      { username: string; video_codes: string[] }
    > = {};
    videosData.forEach((video) => {
      if (!groupedVideos[video.username]) {
        groupedVideos[video.username] = {
          username: video.username,
          video_codes: [],
        };
      }
      groupedVideos[video.username].video_codes.push(video.code);
    });

    return {
      data: Object.values(groupedVideos),
      total: totalUsernameGroups, // Total distinct usernames matching criteria
    };
  }

  async getAllVideoCodes(user_type: 'users' | 'watched'): Promise<string[]> {
    const whereConditions: FindOptionsWhere<InstaContent> = {
      code: Not(IsNull()),
    };
    if (user_type === 'users') {
      whereConditions.isMonitored = true; // Assuming 'users' means monitored content
    } else if (user_type === 'watched') {
      whereConditions.isWatched = true;
    }

    try {
      const videosData = await this.instaContentRepository.find({
        select: ['code'],
        where: whereConditions,
      });
      return videosData.map(({ code }) => code);
    } catch (error: any) {
      this.logger.error(
        `Error fetching all video codes for type ${user_type}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        'Failed to retrieve all video codes.',
      );
    }
  }
}
