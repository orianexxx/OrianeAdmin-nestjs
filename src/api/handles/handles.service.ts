import {
  Injectable,
  Logger,
  InternalServerErrorException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Not, IsNull, Repository } from 'typeorm';
import * as Papa from 'papaparse';
import {
  OrianeUser,
  AccountStatus,
  UserPriority,
} from '../../entities/oriane-user.entity';
import { InstaProfile } from '../../entities/insta-profiles.entity';
import { InstaContent } from '../../entities/content.entity';
import { applyTypeOrmFilters } from 'src/utils/typeorm-filters.util';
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
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }

  async uploadCSV(
    file: Express.Multer.File,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(
      `Received file in service: ${file ? file.originalname : 'No file'}`,
    );
    if (!file || !file.buffer) {
      throw new BadRequestException(
        'No file uploaded or file buffer is missing.',
      );
    }

    this.logger.log(
      `Processing file: ${file.originalname}, size: ${file.size} bytes.`,
    );
    const fileContent = file.buffer.toString('utf-8');

    return new Promise((resolve, reject) => {
      Papa.parse<string[]>(fileContent, {
        header: false,
        skipEmptyLines: true,
        complete: (results: Papa.ParseResult<string[]>) => {
          this.logger.log(
            `CSV parsed successfully. Rows found: ${results.data.length}`,
          );
          if (results.errors && results.errors.length > 0) {
            this.logger.warn(
              `CSV parsed with ${results.errors.length} row-level error(s):`,
            );
            results.errors.forEach((err) => {
              this.logger.warn(`Row ${err.row}: [${err.code}] ${err.message}`);
            });
          }
          const usernames = results.data
            .map((row) => row && row[0])
            .filter(
              (u) => typeof u === 'string' && u.trim() !== '',
            ) as string[];
          this.logger.log(
            `Extracted usernames: ${usernames.join(', ')} (Count: ${usernames.length})`,
          );

          if (usernames.length === 0) {
            this.logger.warn('No valid usernames extracted from the CSV.');
            resolve({
              success: true,
              message:
                'CSV processed, but no valid usernames were found to process.',
            });
            return;
          }

          setImmediate(() => {
            this.processUsernamesInBackground(usernames);
          });

          resolve({
            success: true,
            message: `CSV received with ${usernames.length} usernames. Processing started in background.`,
          });
        },
        error: (err: any) => {
          // TODO: Resolve Papa.ParseError type signature conflict if possible. Using 'any' as a temporary workaround.
          this.logger.error(
            `Fatal CSV parsing error: ${err.message}`,
            err.stack,
          );
          reject(
            new InternalServerErrorException(
              `Error parsing CSV: ${err.message || 'Unknown parsing error.'}`,
            ),
          );
        },
      });
    });
  }

  async processUsernamesInBackground(usernames: string[]): Promise<void> {
    this.logger.log(
      `Starting background processing for ${usernames.length} usernames.`,
    );
    let successCount = 0;
    let errorCount = 0;

    for (const username of usernames) {
      if (!username || typeof username !== 'string' || username.trim() === '') {
        this.logger.warn(`Skipping invalid username entry: '${username}'`);
        errorCount++;
        continue;
      }
      try {
        const trimmedUsername = username.trim();
        const existingUser = await this.orianeUserRepository.findOneBy({
          username: trimmedUsername,
        });
        if (existingUser) {
          if (!existingUser.isWatched) {
            existingUser.isWatched = true;
            // TODO: Potentially update other fields like nextCheckAt for consistency
            await this.orianeUserRepository.save(existingUser);
            this.logger.log(
              `Username ${trimmedUsername} already existed, marked as watched.`,
            );
          } else {
            this.logger.log(
              `Username ${trimmedUsername} already exists and is watched. Skipping.`,
            );
          }
        } else {
          await this.addWatchedHandleInternal(trimmedUsername);
        }
        successCount++;
      } catch (error: any) {
        errorCount++;
        this.logger.error(
          `Error background processing username '${username.trim()}' from CSV: ${error.message || error}`,
          error.stack,
        );
      }
    }
    this.logger.log(
      `Finished background processing all usernames from CSV. Success: ${successCount}, Errors: ${errorCount}.`,
    );
  }

  private async addWatchedHandleInternal(
    username: string,
    tags?: string[],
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
      environment: 'dev', // TODO: Consider making environment configurable or passed in
      lastChecked: null,
      lastCursor: null,
      nextCheckAt: this.getNextMonthStart(),
      createdAt: new Date(),
      firstFetched: null,
      tags: tags || null,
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
      checkFrequency: 43200,
      priority: priority.toLowerCase() as UserPriority,
      isCreator: true,
      isWatched: false,
      isDeactivated: false,
      stateError: false,
      accountStatus: 'Pending' as AccountStatus,
      errorMessage: null,
      environment,
      lastChecked: null,
      lastCursor: null,
      nextCheckAt: new Date(),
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

  async addWatchedHandle(
    username: string,
    tags?: string[],
  ): Promise<{ message: string; data: OrianeUser }> {
    if (!username) {
      throw new BadRequestException('Username is required.');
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

    const savedUser = await this.addWatchedHandleInternal(username, tags);
    this.logger.log(
      `Watched user '${username}' added${tags ? ` with tags: ${tags.join(', ')}` : ''}. Profile collection will be scheduled.`,
    );
    return {
      message: `Watched user '${username}' has been successfully added${tags ? ` with tags: ${tags.join(', ')}` : ''}. Profile collection will be scheduled.`,
      data: savedUser,
    };
  }

  async updateHandle(
    currentUsername: string,
    updates: Partial<
      Pick<OrianeUser, 'username' | 'priority' | 'isCreator' | 'isWatched'> // TODO: Review if 'checkFrequency' should be updatable here
    >,
  ): Promise<{ message: string; updatedUser: OrianeUser }> {
    const userToUpdate = await this.orianeUserRepository.findOneBy({
      username: currentUsername,
    });
    if (!userToUpdate) {
      throw new NotFoundException(
        `User with username ${currentUsername} not found.`,
      );
    }

    try {
      const deleteResult = await this.instaProfileRepository.delete({
        username: currentUsername,
      });
      this.logger.log(
        `Deleted ${deleteResult.affected} rows from insta_profiles for username ${currentUsername}.`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to delete associated profile in insta_profiles for ${currentUsername}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Failed to delete associated profile: ${error.message}`,
      );
    }

    const updatedDataPayload: Partial<OrianeUser> = {
      ...updates,
      stateError: false,
      errorMessage: null,
    };

    if (updates.username && updates.username !== currentUsername) {
      const existingUserWithNewUsername =
        await this.orianeUserRepository.findOneBy({
          username: updates.username,
        });
      if (existingUserWithNewUsername) {
        throw new ConflictException(
          `The new username '${updates.username}' is already taken.`,
        );
      }
    }

    this.orianeUserRepository.merge(userToUpdate, updatedDataPayload);

    try {
      const updatedUser = await this.orianeUserRepository.save(userToUpdate);
      return {
        message: 'User updated successfully.',
        updatedUser,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to update user ${currentUsername}: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `Failed to update user: ${error.message}`,
      );
    }
  }

  async deactivateHandle(username: string): Promise<OrianeUser> {
    // TODO: Confirm if this should operate on 'username' or OrianeUser 'id' (UUID) if it exists and is preferred.
    // Current OrianeUser entity has 'id' as PK and 'username' as unique. Assuming 'username' is the identifier here.
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(`User with username ${username} not found.`);
    }
    user.isDeactivated = true;
    user.nextCheckAt = null;
    user.lastCursor = new Date();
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
    // TODO: Confirm if this should operate on 'username' or OrianeUser 'id'.
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(`User with username ${username} not found.`);
    }
    user.isDeactivated = false;
    user.nextCheckAt = this.getNextMonthStart();
    user.lastCursor = null; // Clear lastCursor on activation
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
    const user = await this.orianeUserRepository.findOneBy({ username });
    if (!user) {
      throw new NotFoundException(
        `User with username '${username}' not found.`,
      );
    }
    return user;
  }

  async getHandles(
    environment: string,
    user_type: 'users' | 'watched',
    offset: number,
    limit: number,
    search?: string,
    filters?: ApiFilter[],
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

    // TODO: Ensure 'applyTypeOrmFilters' is correctly implemented and handles potential SQL injection if filter values are directly interpolated.
    // The provided 'applyTypeOrmFilters' uses parameterized queries, which is good.
    applyTypeOrmFilters(queryBuilder, entityAlias, filters);

    try {
      const [data, total] = await queryBuilder
        .orderBy(`${entityAlias}.createdAt`, 'DESC')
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
    const whereConditionsInstaContent: FindOptionsWhere<InstaContent> = {};
    if (user_type === 'users') {
      whereConditionsInstaContent.isMonitored = true;
    } else if (user_type === 'watched') {
      whereConditionsInstaContent.isWatched = true;
    }

    const distinctUsernamesQb = this.instaContentRepository
      .createQueryBuilder('content')
      .select('DISTINCT content.username', 'username')
      .where(whereConditionsInstaContent);
    if (search) {
      distinctUsernamesQb.andWhere('content.username ILIKE :search', {
        search: `%${search}%`,
      });
    }
    const totalUsernameGroups = await distinctUsernamesQb.getCount();

    const pagedUsernamesResult = await distinctUsernamesQb
      .orderBy('username', 'ASC')
      .skip(offset)
      .limit(limit)
      .getRawMany();

    const pagedUsernames = pagedUsernamesResult.map((u) => u.username);

    if (pagedUsernames.length === 0) {
      return { data: [], total: totalUsernameGroups };
    }

    const videosData = await this.instaContentRepository.find({
      select: ['username', 'code'],
      where: {
        ...whereConditionsInstaContent,
        username: In(pagedUsernames),
      },
      order: { username: 'ASC', createdAt: 'DESC' },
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
      total: totalUsernameGroups,
    };
  }

  async getAllVideoCodes(user_type: 'users' | 'watched'): Promise<string[]> {
    const whereConditions: FindOptionsWhere<InstaContent> = {
      code: Not(IsNull()),
    };
    if (user_type === 'users') {
      whereConditions.isMonitored = true;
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
