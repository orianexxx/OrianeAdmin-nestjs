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
    const accountsAddedToWatchlist = 0;
    const accountsWithUpdatedTags = 0;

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

          // Debug logging for first few results to check field population
          if (results.length < 3) {
            this.logger.log(
              `Result #${results.length + 1} - Username: ${filteredResult.username}, Followers: ${filteredResult.followerCount}, Media: ${filteredResult.mediaCount}, Bio: "${filteredResult.biography?.substring(0, 50) || 'EMPTY'}", PassedFilters: ${filteredResult.passedFilters}`,
            );
            this.logger.log(
              `Raw API fields - follower_count: ${result.user.follower_count}, media_count: ${result.user.media_count}, biography: "${result.user.biography}"`,
            );
          }

          results.push(filteredResult);

          if (filteredResult.passedFilters) {
            totalAccountsFiltered++;

            // Skip database operations to isolate the filtering issue
            this.logger.log(
              `Account passed all filters: ${filteredResult.username}`,
            );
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
      try {
        this.logger.log(
          `Attempting CSV generation for ${filteredResults.length} filtered results`,
        );
        response.csvData = this.generateCsv(filteredResults);
        this.logger.log('CSV generation completed successfully');
      } catch (error) {
        this.logger.error(
          `CSV generation failed: ${error.message}`,
          error.stack,
        );
        // Don't throw, just log and continue without CSV data
        response.csvData = undefined;
      }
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

    // Log filter settings for debugging (only once per bulk operation)
    if (
      filteredResult.username === 'mjewelryy' ||
      filteredResult.username.includes('fashion')
    ) {
      this.logger.log(
        `🔍 FILTER SETTINGS FOR ${filteredResult.username}: excludePrivateAccounts=${filters.excludePrivateAccounts}, minFollowers=${filters.minFollowers}, checkLastPostDate=${filters.checkLastPostDate}`,
      );
    }

    // Filter 1: Not private
    if (filters.excludePrivateAccounts && user.is_private) {
      rejectionReasons.push('Private account');
    }

    // Filter 2: Minimum followers
    const minFollowers = filters.minFollowers || 100;
    const userFollowerCount = user.follower_count || 0;
    this.logger.debug(
      `Checking followers: ${userFollowerCount} vs min ${minFollowers}`,
    );

    if (userFollowerCount < minFollowers) {
      rejectionReasons.push(
        `Less than ${minFollowers} followers (has ${userFollowerCount})`,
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

    // Log all rejections to debug filtering issues
    if (!filteredResult.passedFilters) {
      this.logger.log(
        `❌ REJECTED: ${user.username} (${user.follower_count} followers, private: ${user.is_private}) - ${filteredResult.rejectionReason}`,
      );
    } else {
      this.logger.log(
        `✅ PASSED: ${user.username} (${user.follower_count} followers, private: ${user.is_private})`,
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
    try {
      this.logger.log(`Generating CSV for ${accounts.length} accounts`);

      if (!accounts || accounts.length === 0) {
        this.logger.warn('No accounts to generate CSV for');
        return Papa.unparse([], {
          header: true,
          delimiter: ',',
          quotes: true,
        });
      }

      const csvData = accounts.map((account, index) => {
        // Debug log for first few accounts
        if (index < 3) {
          this.logger.log(
            `CSV Account #${index + 1}: ${account.username}, followers: ${account.followerCount}, media: ${account.mediaCount}`,
          );
        }

        return {
          username: account.username || '',
          full_name: account.fullName || '',
          follower_count: account.followerCount || 0,
          is_verified: account.isVerified || false,
          media_count: account.mediaCount || 0,
          biography:
            account.biography?.replace(/\n/g, ' ')?.replace(/\r/g, '') || '',
          last_post_date: account.lastPostDate
            ? account.lastPostDate.toISOString().split('T')[0]
            : '',
          keyword: account.keyword || '',
        };
      });

      const csv = Papa.unparse(csvData, {
        header: true,
        delimiter: ',',
        quotes: true,
        skipEmptyLines: false,
      });

      this.logger.log(
        `CSV generated successfully, ${csv.split('\n').length - 1} rows`,
      );
      return csv;
    } catch (error) {
      this.logger.error(`Error generating CSV: ${error.message}`, error.stack);
      throw new Error(`Failed to generate CSV: ${error.message}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
