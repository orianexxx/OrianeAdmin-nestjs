import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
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
  maxFollowerCount?: number;
  includePrivateAccounts: boolean;
  minMediaCount: number;
  requireVerified: boolean;
  requireBusiness: boolean;
}

@Injectable()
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

  @Cron(CronExpression.EVERY_30_SECONDS)
  async processPendingJobs(): Promise<void> {
    // Find pending jobs in database
    // Note: We don't select jobData here to avoid column errors
    const pendingJobs = await this.searchJobRepository.find({
      where: { status: SearchAccountJobStatus.PENDING },
      order: { createdAt: 'ASC' },
      take: 1, // Process one job at a time
      select: [
        'id',
        'keywords',
        'totalKeywords',
        'processedKeywords',
        'totalFoundAccounts',
        'filteredAccounts',
        'status',
        'createdAt',
        'startedAt',
        'completedAt',
        'csvFileUrl',
        'errorMessage',
      ],
    });

    if (pendingJobs.length === 0) {
      return; // No pending jobs
    }

    const searchJob = pendingJobs[0];
    this.logger.log(
      `Processing job ${searchJob.id} with ${searchJob.keywords.length} keywords`,
    );

    // Extract job parameters from database record
    const jobId = searchJob.id;
    const keywords = searchJob.keywords;

    // Get filter parameters from job data if available, otherwise use defaults
    // Try to fetch jobData separately to avoid column errors
    let jobData: BulkSearchJobData | undefined;
    try {
      const jobWithData = await this.searchJobRepository.findOne({
        where: { id: jobId },
        select: ['jobData'],
      });
      jobData = (jobWithData as any)?.jobData;
    } catch (error) {
      this.logger.warn('Could not fetch jobData, using default filter values');
    }
    
    const resultsPerKeyword = jobData?.resultsPerKeyword || 100;
    const minFollowerCount = jobData?.minFollowerCount || 10000;
    const maxFollowerCount = jobData?.maxFollowerCount || null;
    const includePrivateAccounts = jobData?.includePrivateAccounts || false;
    const minMediaCount = jobData?.minMediaCount || 0;
    const requireVerified = jobData?.requireVerified || false;
    const requireBusiness = jobData?.requireBusiness || false;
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

          // Process accounts in batches for better performance
          const batchSize = 5; // Process 5 accounts concurrently
          const users = searchResults.users;

          for (let i = 0; i < users.length; i += batchSize) {
            const batch = users.slice(i, i + batchSize);

            // Process batch concurrently
            const batchPromises = batch.map(async (user) => {
              try {
                // Get detailed profile data for accurate follower counts
                const detailedProfile =
                  await this.hikerApiService.getUserByUsername(user.username);

                if (!detailedProfile?.user) {
                  this.logger.warn(
                    `Could not fetch profile for user: ${user.username}`,
                  );
                  return { success: false, filtered: false };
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
                const filterResult = await this.applyFilters(profileUser, {
                  minFollowerCount,
                  maxFollowerCount,
                  includePrivateAccounts,
                  minMediaCount,
                  requireVerified,
                  requireBusiness,
                });
                accountResult.passedFilter = filterResult.passed;
                accountResult.filterReason = filterResult.reason;

                // Save the result
                await this.searchResultRepository.save(accountResult);

                return { success: true, filtered: filterResult.passed };
              } catch (error) {
                this.logger.error(
                  `Error processing user ${user.username}: ${error.message}`,
                );
                return { success: false, filtered: false };
              }
            });

            // Wait for batch to complete
            const batchResults = await Promise.all(batchPromises);

            // Count successful and filtered results
            batchResults.forEach((result) => {
              if (result.success && result.filtered) {
                totalFilteredAccounts++;
              }
            });

            // Small delay between batches to avoid overwhelming the API
            await this.sleep(200);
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
        // Progress tracking through database status updates

        // Small delay between keywords (was 1000ms = 6+ minutes total)
        await this.sleep(200);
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
    filters: {
      minFollowerCount: number;
      maxFollowerCount?: number;
      includePrivateAccounts: boolean;
      minMediaCount: number;
      requireVerified: boolean;
      requireBusiness: boolean;
    },
  ): Promise<{ passed: boolean; reason?: string }> {
    const {
      minFollowerCount,
      maxFollowerCount,
      includePrivateAccounts,
      minMediaCount,
      requireVerified,
      requireBusiness,
    } = filters;

    // Filter 1: Private account check
    if (user.is_private && !includePrivateAccounts) {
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

    // Filter 3: Maximum follower count (if specified)
    if (maxFollowerCount && followerCount > maxFollowerCount) {
      return {
        passed: false,
        reason: `Follower count ${followerCount} above maximum ${maxFollowerCount}`,
      };
    }

    // Filter 4: Recent activity check (posts in last 30 days)
    if (minMediaCount > 0) {
      try {
        const recentMediaCount = await this.getRecentMediaCount(user.pk);
        if (recentMediaCount < minMediaCount) {
          return {
            passed: false,
            reason: `Only ${recentMediaCount} posts in last 30 days, below minimum ${minMediaCount}`,
          };
        }
      } catch {
        // If we can't fetch media, fall back to total media count
        const totalMediaCount = user.media_count || 0;
        if (totalMediaCount < minMediaCount) {
          return {
            passed: false,
            reason: `Could not verify recent activity, total media count ${totalMediaCount} below minimum ${minMediaCount}`,
          };
        }
      }
    }

    // Filter 5: Verified account requirement
    if (requireVerified && !user.is_verified) {
      return { passed: false, reason: 'Account is not verified' };
    }

    // Filter 6: Business account requirement
    if (requireBusiness && !user.is_business) {
      return { passed: false, reason: 'Account is not a business account' };
    }

    return { passed: true };
  }

  private async getRecentMediaCount(userId: string): Promise<number> {
    try {
      // Get user's recent media
      const mediaResponse = await this.hikerApiService.getUserMedias(userId);

      if (!mediaResponse?.items || !Array.isArray(mediaResponse.items)) {
        return 0;
      }

      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds

      // Count media posted in the last 30 days
      const recentMedia = mediaResponse.items.filter((media: any) => {
        const mediaTimestamp = media.taken_at ? media.taken_at * 1000 : 0; // Convert to milliseconds
        return mediaTimestamp >= thirtyDaysAgo;
      });

      return recentMedia.length;
    } catch (error) {
      this.logger.warn(
        `Could not fetch recent media for user ${userId}: ${error.message}`,
      );
      throw error; // Let the caller handle fallback
    }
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
