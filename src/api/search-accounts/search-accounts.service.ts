import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as Papa from 'papaparse';
import { HikerApiClientService } from '../hiker-api-client/hiker-api-client.service';
import { OrianeUser } from '../../entities/oriane-user.entity';
import {
  BulkSearchAccountsDto,
  SearchAccountsByKeywordDto,
  SearchAccountResult,
  FilteredAccountResult,
  BulkSearchResponse,
} from './dto/search-accounts.dto';

@Injectable()
export class SearchAccountsService {
  private readonly logger = new Logger(SearchAccountsService.name);

  constructor(
    private readonly hikerApiService: HikerApiClientService,
    @InjectRepository(OrianeUser)
    private readonly orianeUserRepository: Repository<OrianeUser>,
  ) {}

  async searchAccountsByKeyword(
    dto: SearchAccountsByKeywordDto,
  ): Promise<SearchAccountResult[]> {
    this.logger.log(`Searching for accounts with keyword: ${dto.keyword}`);

    try {
      const response = await this.hikerApiService.searchAccountsV2(
        dto.keyword,
        dto.count,
      );

      if (!response || !response.users) {
        this.logger.warn(`No users found for keyword: ${dto.keyword}`);
        return [];
      }

      return response.users.map((user: any) => ({
        user: {
          pk: user.pk,
          username: user.username,
          full_name: user.full_name,
          is_private: user.is_private,
          profile_pic_url: user.profile_pic_url,
          is_verified: user.is_verified,
          media_count: user.media_count,
          follower_count: user.follower_count,
          following_count: user.following_count,
          biography: user.biography,
          external_url: user.external_url,
          account_type: user.account_type,
          is_business: user.is_business,
          category: user.category,
        },
      }));
    } catch (error) {
      this.logger.error(
        `Error searching accounts for keyword ${dto.keyword}: ${error.message}`,
      );
      throw new InternalServerErrorException(
        `Failed to search accounts for keyword: ${dto.keyword}`,
      );
    }
  }

  async bulkSearchAccounts(
    dto: BulkSearchAccountsDto,
  ): Promise<BulkSearchResponse> {
    const startTime = Date.now();
    this.logger.log(
      `Starting bulk search for ${dto.keywords.length} keywords (checkLastPostDate: ${dto.checkLastPostDate}, excludePrivateAccounts: ${dto.excludePrivateAccounts}, minFollowers: ${dto.minFollowers})`,
    );

    const results: FilteredAccountResult[] = [];
    let totalAccountsFound = 0;
    let totalAccountsFiltered = 0;
    let accountsAddedToWatchlist = 0;
    let accountsWithUpdatedTags = 0;

    for (const keyword of dto.keywords) {
      try {
        this.logger.log(`Processing keyword: ${keyword}`);

        const searchResults = await this.searchAccountsByKeyword({
          keyword,
          count: dto.countPerKeyword,
        });

        this.logger.log(
          `Found ${searchResults.length} accounts for keyword: ${keyword}`,
        );
        totalAccountsFound += searchResults.length;

        for (const result of searchResults) {
          const filteredResult = await this.applyFiltersAndProcess(
            result,
            keyword,
            dto,
          );

          // Debug logging for first result to check field population
          if (results.length === 0) {
            this.logger.debug(
              `First result sample - Username: ${filteredResult.username}, Followers: ${filteredResult.followerCount}, Media: ${filteredResult.mediaCount}, Bio: ${filteredResult.biography?.substring(0, 50)}...`,
            );
          }

          results.push(filteredResult);

          if (filteredResult.passedFilters) {
            totalAccountsFiltered++;

            // Check if handle already exists and update tags accordingly
            const existingUser = await this.orianeUserRepository.findOne({
              where: { username: filteredResult.username },
            });

            if (existingUser) {
              // Handle already exists - check and update tags
              const currentTags = existingUser.tags || [];
              if (!currentTags.includes(keyword)) {
                currentTags.push(keyword);
                existingUser.tags = currentTags;
                await this.orianeUserRepository.save(existingUser);
                accountsWithUpdatedTags++;
                this.logger.log(
                  `Added tag "${keyword}" to existing user: ${filteredResult.username}`,
                );
              }
            } else {
              // Add new handle to watchlist
              await this.addToWatchlist(filteredResult, keyword);
              accountsAddedToWatchlist++;
            }
          }
        }

        const keywordPassed = results.filter(
          (r) => r.keyword === keyword && r.passedFilters,
        ).length;
        this.logger.log(
          `Keyword "${keyword}": ${searchResults.length} found, ${keywordPassed} passed filters`,
        );

        // Add small delay to avoid rate limiting
        await this.sleep(200);
      } catch (error) {
        this.logger.error(
          `Error processing keyword ${keyword}: ${error.message}`,
        );
        // Continue with next keyword instead of failing completely
        continue;
      }
    }

    const filteredResults = results.filter((r) => r.passedFilters);
    const displayLimit = 100;

    const response: BulkSearchResponse = {
      totalKeywordsSearched: dto.keywords.length,
      totalAccountsFound,
      totalAccountsFiltered,
      accountsAddedToWatchlist,
      accountsWithUpdatedTags,
      results: filteredResults,
      displayedResults: filteredResults.slice(0, displayLimit),
      totalResults: filteredResults.length,
    };

    if (dto.returnAsCsv) {
      response.csvData = this.generateCsv(filteredResults);
    }

    const duration = Date.now() - startTime;
    this.logger.log(
      `Bulk search completed in ${duration}ms. Found: ${totalAccountsFound}, Filtered: ${totalAccountsFiltered}, Added: ${accountsAddedToWatchlist}, Updated tags: ${accountsWithUpdatedTags}`,
    );
    this.logger.debug(
      `Filter summary - Total results: ${results.length}, Passed filters: ${filteredResults.length}, Display limit: ${displayLimit}`,
    );

    return response;
  }

  private async applyFiltersAndProcess(
    result: SearchAccountResult,
    keyword: string,
    filters: BulkSearchAccountsDto,
  ): Promise<FilteredAccountResult> {
    const user = result.user;
    const filteredResult: FilteredAccountResult = {
      username: user.username,
      fullName: user.full_name,
      followerCount: user.follower_count,
      isPrivate: user.is_private,
      isVerified: user.is_verified,
      mediaCount: user.media_count,
      biography: user.biography,
      keyword,
      passedFilters: true,
    };

    // Apply filters
    const rejectionReasons: string[] = [];

    // Filter 1: Not private
    if (filters.excludePrivateAccounts && user.is_private) {
      rejectionReasons.push('Private account');
    }

    // Filter 2: Minimum followers
    if (user.follower_count < (filters.minFollowers || 100)) {
      rejectionReasons.push(
        `Less than ${filters.minFollowers || 100} followers`,
      );
    }

    // Filter 3: Has posted in the last 30 days (optional - expensive operation)
    if (filters.checkLastPostDate) {
      try {
        const profileInfo = await this.hikerApiService.getUserByUsername(
          user.username,
        );

        if (profileInfo && profileInfo.user) {
          // Try to get recent media to check last post date
          const recentMedia = await this.hikerApiService.getUserMedias(
            profileInfo.user.pk,
            undefined,
          );

          if (
            recentMedia &&
            recentMedia.items &&
            recentMedia.items.length > 0
          ) {
            const lastPost = recentMedia.items[0];
            const lastPostDate = new Date(lastPost.taken_at * 1000); // Convert Unix timestamp
            const daysSinceLastPost = Math.floor(
              (Date.now() - lastPostDate.getTime()) / (1000 * 60 * 60 * 24),
            );

            filteredResult.lastPostDate = lastPostDate;

            if (daysSinceLastPost > (filters.maxDaysSinceLastPost || 30)) {
              rejectionReasons.push(
                `Last post was ${daysSinceLastPost} days ago`,
              );
            }
          } else {
            rejectionReasons.push('No recent posts found');
          }
        }
      } catch (error) {
        this.logger.warn(
          `Could not fetch additional profile info for ${user.username}: ${error.message}`,
        );
        rejectionReasons.push('Could not verify recent activity');
      }
    }

    if (rejectionReasons.length > 0) {
      filteredResult.passedFilters = false;
      filteredResult.rejectionReason = rejectionReasons.join(', ');
    }

    // Debug logging for filtering issues (removed condition that referenced unavailable variable)
    if (!filteredResult.passedFilters) {
      this.logger.debug(
        `Account rejected: ${user.username} - ${filteredResult.rejectionReason}`,
      );
    }

    return filteredResult;
  }

  private async addToWatchlist(
    account: FilteredAccountResult,
    keyword: string,
  ): Promise<void> {
    try {
      const newUser = this.orianeUserRepository.create({
        username: account.username,
        checkFrequency: 43200,
        priority: 'medium',
        isWatched: true,
        isCreator: false,
        isDeactivated: false,
        stateError: false,
        accountStatus: 'Pending',
        errorMessage: null,
        environment: 'dev',
        lastChecked: null,
        lastCursor: null,
        nextCheckAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
        createdAt: new Date(),
        firstFetched: null,
        tags: [keyword],
      });

      await this.orianeUserRepository.save(newUser);
      this.logger.log(
        `Added new watched handle: ${account.username} with tag: ${keyword}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to add account ${account.username} to watchlist: ${error.message}`,
      );
      throw error;
    }
  }

  private generateCsv(accounts: FilteredAccountResult[]): string {
    const csvData = accounts.map((account) => ({
      username: account.username,
      full_name: account.fullName,
      follower_count: account.followerCount,
      is_verified: account.isVerified,
      media_count: account.mediaCount,
      biography: account.biography?.replace(/\n/g, ' ') || '',
      last_post_date: account.lastPostDate
        ? account.lastPostDate.toISOString().split('T')[0]
        : '',
      keyword: account.keyword,
    }));

    return Papa.unparse(csvData, {
      header: true,
      delimiter: ',',
      quotes: true,
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
