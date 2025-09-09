import {
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inject } from '@nestjs/common';
import { AwsSqsService } from '../../aws/aws.sqs.service';
import { SQS_SEARCH_ACCOUNTS_SERVICE } from '../../aws/aws.module';
import { HikerApiClientService } from '../hiker-api-client/hiker-api-client.service';
import {
  SearchAccountJob,
  SearchAccountJobStatus,
} from '../../entities/search-account-job.entity';
import { SearchAccountResult } from '../../entities/search-account-result.entity';
import { SearchAccountsByKeywordDto } from './dto/search-accounts.dto';
import {
  BulkSearchAccountsDto,
  BulkSearchResponseDto,
  SearchJobStatusDto,
  CsvSearchAccountsDto,
} from './dto/bulk-search-accounts.dto';
import { BulkSearchJobData } from './search-accounts-job.processor';
import * as csv from 'csv-parser';
import { Readable } from 'stream';

@Injectable()
export class SearchAccountsService {
  private readonly logger = new Logger(SearchAccountsService.name);

  constructor(
    private readonly hikerApiService: HikerApiClientService,
    @InjectRepository(SearchAccountJob)
    private readonly searchJobRepository: Repository<SearchAccountJob>,
    @InjectRepository(SearchAccountResult)
    private readonly searchResultRepository: Repository<SearchAccountResult>,
    @Inject(SQS_SEARCH_ACCOUNTS_SERVICE)
    private readonly searchSqsService: AwsSqsService,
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

      this.logger.log(
        `Found ${response.users.length} accounts for keyword: ${dto.keyword}`,
      );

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

  async startBulkSearch(
    dto: BulkSearchAccountsDto,
  ): Promise<BulkSearchResponseDto> {
    this.logger.log(`Starting bulk search for ${dto.keywords.length} keywords`);

    try {
      // Create job record in database with timeout protection
      const searchJob = new SearchAccountJob();
      searchJob.keywords = dto.keywords;
      searchJob.totalKeywords = dto.keywords.length;
      searchJob.status = SearchAccountJobStatus.PENDING;
      searchJob.processedKeywords = 0;
      searchJob.totalFoundAccounts = 0;
      searchJob.filteredAccounts = 0;

      // Store job parameters for the processor (if jobData column exists)
      // Note: We'll try to set jobData but won't fail if the column doesn't exist
      const jobParams = {
        resultsPerKeyword: dto.resultsPerKeyword || 100,
        minFollowerCount: dto.minFollowers || 10000,
        maxFollowerCount: dto.maxFollowers,
        includePrivateAccounts: dto.includePrivateAccounts || false,
        minMediaCount: dto.minPostsInLastMonth || 1,
        requireVerified: dto.requireVerified || false,
        requireBusiness: dto.requireBusiness || false,
      };
      
      // Only set jobData if we can (column exists)
      try {
        (searchJob as any).jobData = jobParams;
      } catch {
        this.logger.warn(
          'jobData column does not exist yet, using default filter values',
        );
      }

      this.logger.log(`Saving job to database...`);
      const savedJob = (await Promise.race([
        this.searchJobRepository.save(searchJob),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Database save timeout')), 10000),
        ),
      ])) as SearchAccountJob;

      // Add job to queue
      const jobData: BulkSearchJobData = {
        jobId: savedJob.id,
        keywords: dto.keywords,
        resultsPerKeyword: dto.resultsPerKeyword || 100,
        minFollowerCount: dto.minFollowers || 10000,
        maxFollowerCount: dto.maxFollowers,
        includePrivateAccounts: dto.includePrivateAccounts || false,
        minMediaCount: dto.minPostsInLastMonth || 1,
        requireVerified: dto.requireVerified || false,
        requireBusiness: dto.requireBusiness || false,
      };

      this.logger.log(`Sending job to SQS queue...`);
      await Promise.race([
        this.searchSqsService.sendMessage(jobData),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('SQS send timeout')), 10000),
        ),
      ]);

      // Calculate estimated time (roughly 2 seconds per keyword + processing time)
      const estimatedTimeMinutes = Math.ceil((dto.keywords.length * 2) / 60);

      return {
        searchAccountsId: savedJob.id,
        status: SearchAccountJobStatus.PENDING,
        totalKeywords: dto.keywords.length,
        estimatedTimeMinutes,
        message: 'Bulk search job started successfully',
      };
    } catch (error) {
      this.logger.error(
        `Error starting bulk search: ${error.message}`,
        error.stack,
      );

      // Provide more specific error messages
      if (error.message === 'Database save timeout') {
        throw new InternalServerErrorException(
          'Database connection timeout. Please try again.',
        );
      } else if (error.message === 'SQS send timeout') {
        throw new InternalServerErrorException(
          'SQS queue connection timeout. Please try again.',
        );
      }

      throw new InternalServerErrorException(
        `Failed to start bulk search job: ${error.message}`,
      );
    }
  }

  async startCsvSearch(
    file: Express.Multer.File,
    dto: CsvSearchAccountsDto,
  ): Promise<BulkSearchResponseDto> {
    this.logger.log(`Starting CSV search with file: ${file.originalname}`);

    try {
      // Parse CSV and extract keywords from first column
      const keywords = await this.parseKeywordsFromCsv(file);

      this.logger.log(`Extracted ${keywords.length} keywords from CSV`);

      if (keywords.length === 0) {
        throw new InternalServerErrorException(
          'No valid keywords found in CSV file',
        );
      }

      // Create job record in database
      const searchJob = new SearchAccountJob();
      searchJob.keywords = keywords;
      searchJob.totalKeywords = keywords.length;
      searchJob.status = SearchAccountJobStatus.PENDING;
      searchJob.processedKeywords = 0;
      searchJob.totalFoundAccounts = 0;
      searchJob.filteredAccounts = 0;

      // Store job parameters for the processor (if jobData column exists)
      // Note: We'll try to set jobData but won't fail if the column doesn't exist
      const jobParams = {
        resultsPerKeyword: dto.resultsPerKeyword || 100,
        minFollowerCount: dto.minFollowers || 10000,
        maxFollowerCount: dto.maxFollowers,
        includePrivateAccounts: dto.includePrivateAccounts || false,
        minMediaCount: dto.minPostsInLastMonth || 1,
        requireVerified: dto.requireVerified || false,
        requireBusiness: dto.requireBusiness || false,
      };
      
      // Only set jobData if we can (column exists)
      try {
        (searchJob as any).jobData = jobParams;
      } catch {
        this.logger.warn(
          'jobData column does not exist yet, using default filter values',
        );
      }

      this.logger.log(`Saving job to database...`);
      const savedJob = (await Promise.race([
        this.searchJobRepository.save(searchJob),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Database save timeout')), 10000),
        ),
      ])) as SearchAccountJob;

      // Add job to queue
      const jobData: BulkSearchJobData = {
        jobId: savedJob.id,
        keywords: keywords,
        resultsPerKeyword: dto.resultsPerKeyword || 100,
        minFollowerCount: dto.minFollowers || 10000,
        maxFollowerCount: dto.maxFollowers,
        includePrivateAccounts: dto.includePrivateAccounts || false,
        minMediaCount: dto.minPostsInLastMonth || 1,
        requireVerified: dto.requireVerified || false,
        requireBusiness: dto.requireBusiness || false,
      };

      this.logger.log(`Sending job to SQS queue...`);
      await Promise.race([
        this.searchSqsService.sendMessage(jobData),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('SQS send timeout')), 10000),
        ),
      ]);

      // Calculate estimated time (roughly 2 seconds per keyword + processing time)
      const estimatedTimeMinutes = Math.ceil((keywords.length * 2) / 60);

      return {
        searchAccountsId: savedJob.id,
        status: SearchAccountJobStatus.PENDING,
        totalKeywords: keywords.length,
        estimatedTimeMinutes,
        message: 'CSV search job started successfully',
      };
    } catch (error) {
      this.logger.error(
        `Error starting CSV search: ${error.message}`,
        error.stack,
      );

      // Provide more specific error messages
      if (error.message === 'Database save timeout') {
        throw new InternalServerErrorException(
          'Database connection timeout. Please try again.',
        );
      } else if (error.message === 'SQS send timeout') {
        throw new InternalServerErrorException(
          'SQS queue connection timeout. Please try again.',
        );
      }

      throw new InternalServerErrorException(
        `Failed to start CSV search job: ${error.message}`,
      );
    }
  }

  private async parseKeywordsFromCsv(
    file: Express.Multer.File,
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const keywords: string[] = [];
      const stream = Readable.from(file.buffer);

      stream
        .pipe(csv())
        .on('data', (row) => {
          // Get the first column value (header or data)
          const firstColumnValue = Object.values(row)[0] as string;

          if (firstColumnValue && typeof firstColumnValue === 'string') {
            const keyword = firstColumnValue.trim();

            // Skip empty keywords and common header names
            if (
              keyword &&
              keyword.toLowerCase() !== 'keyword' &&
              keyword.toLowerCase() !== 'keywords' &&
              keyword.toLowerCase() !== 'search_term' &&
              keyword.toLowerCase() !== 'term'
            ) {
              keywords.push(keyword);
            }
          }
        })
        .on('end', () => {
          this.logger.log(`Parsed ${keywords.length} keywords from CSV`);
          resolve(keywords);
        })
        .on('error', (error) => {
          this.logger.error(`Error parsing CSV: ${error.message}`);
          reject(new InternalServerErrorException('Failed to parse CSV file'));
        });
    });
  }

  async healthCheck() {
    const results: any = {
      timestamp: new Date().toISOString(),
      database: { connected: false, responseTime: 0 },
      redis: { connected: false, responseTime: 0 },
      overall: 'unhealthy',
    };

    // Test database connection
    try {
      const start = Date.now();
      await this.searchJobRepository.query('SELECT 1');
      results.database.connected = true;
      results.database.responseTime = Date.now() - start;
      this.logger.log(
        `Database connection OK (${results.database.responseTime}ms)`,
      );
    } catch (error) {
      this.logger.error(`Database connection failed: ${error.message}`);
      results.database = {
        connected: false,
        responseTime: 0,
        error: error.message,
      };
    }

    // Test SQS connection
    try {
      const start = Date.now();
      // Test SQS by sending a small health check message
      await this.searchSqsService.sendMessage({
        type: 'healthCheck',
        timestamp: new Date().toISOString(),
      });
      results.redis.connected = true; // Keep same structure for now
      results.redis.responseTime = Date.now() - start;
      this.logger.log(`SQS connection OK (${results.redis.responseTime}ms)`);
    } catch (error) {
      this.logger.error(`SQS connection failed: ${error.message}`);
      results.redis = {
        connected: false,
        responseTime: 0,
        error: error.message,
      };
    }

    results.overall =
      results.database.connected && results.redis.connected
        ? 'healthy'
        : 'unhealthy';

    return results;
  }

  async getJobStatus(searchAccountsId: string): Promise<SearchJobStatusDto> {
    this.logger.log(`Getting status for job ${searchAccountsId}`);

    try {
      const job = await this.searchJobRepository.findOne({
        where: { id: searchAccountsId },
      });

      if (!job) {
        throw new NotFoundException(`Search job ${searchAccountsId} not found`);
      }

      const progressPercentage =
        job.totalKeywords > 0
          ? Math.round((job.processedKeywords / job.totalKeywords) * 100)
          : 0;

      let estimatedTimeRemainingMinutes: number | undefined;
      if (job.status === SearchAccountJobStatus.PROCESSING && job.startedAt) {
        const elapsedMinutes =
          (Date.now() - job.startedAt.getTime()) / (1000 * 60);
        const remainingKeywords = job.totalKeywords - job.processedKeywords;
        const avgTimePerKeyword =
          elapsedMinutes / Math.max(job.processedKeywords, 1);
        estimatedTimeRemainingMinutes = Math.ceil(
          remainingKeywords * avgTimePerKeyword,
        );
      }

      return {
        searchAccountsId: job.id,
        status: job.status,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        totalKeywords: job.totalKeywords,
        processedKeywords: job.processedKeywords,
        totalFoundAccounts: job.totalFoundAccounts,
        filteredAccounts: job.filteredAccounts,
        csvFileUrl: job.csvFileUrl,
        progressPercentage,
        errorMessage: job.errorMessage,
        estimatedTimeRemainingMinutes,
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Error getting job status: ${error.message}`);
      throw new InternalServerErrorException('Failed to get job status');
    }
  }

  async generateCsvForJob(searchAccountsId: string): Promise<string> {
    this.logger.log(`Generating CSV for job ${searchAccountsId}`);

    try {
      const job = await this.searchJobRepository.findOne({
        where: { id: searchAccountsId },
      });

      if (!job) {
        throw new NotFoundException(`Search job ${searchAccountsId} not found`);
      }

      if (job.status !== SearchAccountJobStatus.COMPLETED) {
        throw new InternalServerErrorException('Job is not completed yet');
      }

      // Get filtered results from database
      const results = await this.searchResultRepository.find({
        where: {
          jobId: searchAccountsId,
          passedFilter: true,
        },
        order: { keyword: 'ASC', username: 'ASC' },
      });

      if (results.length === 0) {
        throw new NotFoundException(
          'No filtered results available for this job',
        );
      }

      // Generate CSV content
      const csvHeader =
        [
          'Keyword',
          'Username',
          'User ID',
          'Full Name',
          'Follower Count',
          'Following Count',
          'Media Count',
          'Is Verified',
          'Is Business',
          'Category',
          'Biography',
          'External URL',
        ].join(',') + '\n';

      const csvRows = results.map((result) =>
        [
          `"${result.keyword}"`,
          `"${result.username}"`,
          `"${result.userPk}"`,
          `"${result.fullName || ''}"`,
          result.followerCount,
          result.followingCount,
          result.mediaCount,
          result.isVerified ? 'Yes' : 'No',
          result.isBusiness ? 'Yes' : 'No',
          `"${result.category || ''}"`,
          `"${(result.biography || '').replace(/"/g, '""')}"`, // Escape quotes
          `"${result.externalUrl || ''}"`,
        ].join(','),
      );

      return csvHeader + csvRows.join('\n');
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }
      this.logger.error(`Error generating CSV: ${error.message}`);
      throw new InternalServerErrorException('Failed to generate CSV');
    }
  }
}
