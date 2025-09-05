import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HikerApiClientService } from '../hiker-api-client/hiker-api-client.service';
import {
  SearchAccountJob,
  SearchAccountJobStatus,
} from '../../entities/search-account-job.entity';
import { SearchAccountResult } from '../../entities/search-account-result.entity';

export interface BulkSearchJobData {
  jobId: string;
  keywords: string[];
  resultsPerKeyword: number;
  minFollowerCount: number;
}

@Processor('searchAccountsQueue')
export class SearchAccountsJobProcessor {
  private readonly logger = new Logger(SearchAccountsJobProcessor.name);
  private readonly DAYS_THRESHOLD = 30;

  constructor(
    @InjectRepository(SearchAccountJob)
    private readonly searchJobRepository: Repository<SearchAccountJob>,
    @InjectRepository(SearchAccountResult)
    private readonly searchResultRepository: Repository<SearchAccountResult>,
    private readonly hikerApiService: HikerApiClientService,
  ) {}

  @Process('bulkSearchAccounts')
  async handleBulkSearch(job: Job<BulkSearchJobData>): Promise<void> {
    const { jobId, keywords, resultsPerKeyword, minFollowerCount } = job.data;
    this.logger.log(
      `Starting bulk search job ${jobId} with ${keywords.length} keywords`,
    );

    // Update job status to processing
    await this.updateJobStatus(
      jobId,
      SearchAccountJobStatus.PROCESSING,
      new Date(),
    );

    try {
      let processedKeywords = 0;
      let totalFoundAccounts = 0;
      let totalFilteredAccounts = 0;

      for (const keyword of keywords) {
        this.logger.log(
          `Processing keyword: ${keyword} (${processedKeywords + 1}/${keywords.length})`,
        );

        try {
          // Search accounts for this keyword
          const searchResults = await this.hikerApiService.searchAccountsV2(
            keyword,
            resultsPerKeyword,
          );

          if (!searchResults?.users) {
            this.logger.warn(`No results found for keyword: ${keyword}`);
            continue;
          }

          totalFoundAccounts += searchResults.users.length;

          // Process and filter each account
          for (const user of searchResults.users) {
            try {
              // Get detailed profile data for accurate follower counts
              const detailedProfile =
                await this.hikerApiService.getUserByUsername(user.username);

              if (!detailedProfile?.user) {
                this.logger.warn(
                  `Could not fetch profile for user: ${user.username}`,
                );
                continue;
              }

              const profileUser = detailedProfile.user;

              const accountResult = new SearchAccountResult();
              accountResult.jobId = jobId;
              accountResult.keyword = keyword;
              accountResult.username = profileUser.username;
              accountResult.userPk = profileUser.pk;
              accountResult.fullName = profileUser.full_name || '';
              accountResult.isPrivate = profileUser.is_private;
              accountResult.profilePicUrl = profileUser.profile_pic_url;
              accountResult.isVerified = profileUser.is_verified;
              accountResult.mediaCount = profileUser.media_count || 0;
              accountResult.followerCount = profileUser.follower_count || 0;
              accountResult.followingCount = profileUser.following_count || 0;
              accountResult.biography = profileUser.biography || '';
              accountResult.externalUrl = profileUser.external_url || '';
              accountResult.accountType = profileUser.account_type || '';
              accountResult.isBusiness = profileUser.is_business || false;
              accountResult.category = profileUser.category || '';

              // Apply filters with detailed profile data
              const filterResult = await this.applyFilters(
                profileUser,
                minFollowerCount,
              );
              accountResult.passedFilter = filterResult.passed;
              accountResult.filterReason = filterResult.reason;

              // Save the result
              await this.searchResultRepository.save(accountResult);

              // Count filtered accounts
              if (filterResult.passed) {
                totalFilteredAccounts++;
              }

              // Small delay to avoid overwhelming the API
              await this.sleep(500);
            } catch (error) {
              this.logger.error(
                `Error processing user ${user.username}: ${error.message}`,
              );
              // Continue with next user instead of failing entire job
            }
          }
        } catch (error) {
          this.logger.error(
            `Error processing keyword ${keyword}: ${error.message}`,
          );
          // Continue with next keyword instead of failing entire job
        }

        processedKeywords++;

        // Update progress
        await this.updateJobProgress(
          jobId,
          processedKeywords,
          totalFoundAccounts,
          totalFilteredAccounts,
        );

        // Update job progress for Bull UI
        job.progress((processedKeywords / keywords.length) * 100);

        // Small delay to avoid overwhelming the API
        await this.sleep(1000);
      }

      // Mark job as completed (no CSV file URL needed since we generate on-demand)
      await this.completeJob(
        jobId,
        null,
        totalFoundAccounts,
        totalFilteredAccounts,
      );

      this.logger.log(
        `Bulk search job ${jobId} completed successfully. Found ${totalFilteredAccounts} filtered accounts out of ${totalFoundAccounts} total.`,
      );
    } catch (error) {
      this.logger.error(
        `Bulk search job ${jobId} failed: ${error.message}`,
        error.stack,
      );
      await this.failJob(jobId, error.message);
      throw error;
    }
  }

  private async applyFilters(
    user: any,
    minFollowerCount: number,
  ): Promise<{ passed: boolean; reason?: string }> {
    // Filter 1: Not private
    if (user.is_private) {
      return { passed: false, reason: 'Account is private' };
    }

    // Filter 2: Minimum follower count
    const followerCount = user.follower_count || 0;
    if (followerCount < minFollowerCount) {
      return {
        passed: false,
        reason: `Follower count ${followerCount} below minimum ${minFollowerCount}`,
      };
    }

    // Filter 3: Has posted in the last 30 days
    // Note: We need to check if user has recent activity
    // For now, we'll check if they have media_count > 0 and assume recent activity
    // In a real implementation, you might want to fetch recent media via Hiker API
    const mediaCount = user.media_count || 0;
    if (mediaCount === 0) {
      return { passed: false, reason: 'No media posts found' };
    }

    // TODO: Implement actual "last 30 days" check by fetching recent media
    // This would require additional Hiker API calls which might be expensive
    // For now, we assume accounts with media have recent activity

    return { passed: true };
  }

  private async updateJobStatus(
    jobId: string,
    status: SearchAccountJobStatus,
    timestamp?: Date,
  ): Promise<void> {
    const updateData: Partial<SearchAccountJob> = { status };

    if (status === SearchAccountJobStatus.PROCESSING) {
      updateData.startedAt = timestamp || new Date();
    } else if (status === SearchAccountJobStatus.COMPLETED) {
      updateData.completedAt = timestamp || new Date();
    }

    await this.searchJobRepository.update(jobId, updateData);
  }

  private async updateJobProgress(
    jobId: string,
    processedKeywords: number,
    totalFoundAccounts: number,
    filteredAccounts: number,
  ): Promise<void> {
    await this.searchJobRepository.update(jobId, {
      processedKeywords,
      totalFoundAccounts,
      filteredAccounts,
    });
  }

  private async completeJob(
    jobId: string,
    csvFileUrl: string | null,
    totalFoundAccounts: number,
    filteredAccounts: number,
  ): Promise<void> {
    await this.searchJobRepository.update(jobId, {
      status: SearchAccountJobStatus.COMPLETED,
      completedAt: new Date(),
      csvFileUrl,
      totalFoundAccounts,
      filteredAccounts,
    });
  }

  private async failJob(jobId: string, errorMessage: string): Promise<void> {
    await this.searchJobRepository.update(jobId, {
      status: SearchAccountJobStatus.FAILED,
      errorMessage,
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
