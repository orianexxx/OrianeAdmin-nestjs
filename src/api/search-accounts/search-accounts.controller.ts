import {
  Controller,
  Post,
  Body,
  HttpStatus,
  Logger,
  UseGuards,
  Res,
  Param,
  Get,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { SearchAccountsService } from './search-accounts.service';

import { SearchAccountsByKeywordDto } from './dto/search-accounts.dto';
import {
  BulkSearchAccountsDto,
  BulkSearchResponseDto,
  SearchJobStatusDto,
} from './dto/bulk-search-accounts.dto';

@ApiTags('Search For Accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('search-accounts/instagram/')
export class SearchAccountsController {
  private readonly logger = new Logger(SearchAccountsController.name);

  constructor(private readonly searchAccountsService: SearchAccountsService) {}

  @Post('search-keyword')
  @ApiOperation({
    summary: 'Search accounts by single keyword',
    description:
      'Search for Instagram accounts using a single keyword via Hiker API',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Successfully retrieved accounts for the keyword',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid keyword or parameters provided',
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'Failed to search accounts',
  })
  async searchAccountsByKeyword(@Body() dto: SearchAccountsByKeywordDto) {
    this.logger.log(`Received keyword search request for: ${dto.keyword}`);

    const results =
      await this.searchAccountsService.searchAccountsByKeyword(dto);

    return {
      success: true,
      data: {
        keyword: dto.keyword,
        count: results.length,
        accounts: results,
      },
      message: `Found ${results.length} accounts for keyword "${dto.keyword}"`,
    };
  }

  @Post('bulk-search')
  @ApiOperation({
    summary: 'Start bulk search across multiple keywords',
    description:
      'Start an async bulk search job for multiple keywords with filtering. Returns a job ID to track progress.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Bulk search job started successfully',
    type: BulkSearchResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid keywords or parameters provided',
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'Failed to start bulk search job',
  })
  async startBulkSearch(
    @Body() dto: BulkSearchAccountsDto,
  ): Promise<BulkSearchResponseDto> {
    this.logger.log(
      `Received bulk search request for ${dto.keywords.length} keywords`,
    );

    const result = await this.searchAccountsService.startBulkSearch(dto);

    return result;
  }

  @Get('health')
  @ApiOperation({
    summary: 'Health check for search accounts service',
    description:
      'Checks database and Redis queue connectivity for debugging production issues',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Health check results',
  })
  async healthCheck() {
    this.logger.log('Performing health check...');
    return await this.searchAccountsService.healthCheck();
  }

  @Get('job/:searchAccountsId/status')
  @ApiOperation({
    summary: 'Get bulk search job status',
    description:
      'Check the status of a bulk search job, including progress and results when complete.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Job status retrieved successfully',
    type: SearchJobStatusDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Search job not found',
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'Failed to get job status',
  })
  async getJobStatus(
    @Param('searchAccountsId') searchAccountsId: string,
  ): Promise<SearchJobStatusDto> {
    this.logger.log(`Received status request for job: ${searchAccountsId}`);

    const status =
      await this.searchAccountsService.getJobStatus(searchAccountsId);

    return status;
  }

  @Get('job/:searchAccountsId/download')
  @ApiOperation({
    summary: 'Download CSV results',
    description:
      'Download the filtered results as a CSV file. Only available when job is completed.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'CSV file downloaded successfully',
    content: {
      'text/csv': {
        schema: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Search job not found or no results available',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Job is not completed yet',
  })
  async downloadResults(
    @Param('searchAccountsId') searchAccountsId: string,
    @Res() res: Response,
  ): Promise<void> {
    this.logger.log(`Received download request for job: ${searchAccountsId}`);

    try {
      const csvContent =
        await this.searchAccountsService.generateCsvForJob(searchAccountsId);

      const fileName = `search-accounts-${searchAccountsId}-${Date.now()}.csv`;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName}"`,
      );
      res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

      res.send(csvContent);
    } catch (error) {
      res.status(error.status || HttpStatus.INTERNAL_SERVER_ERROR).json({
        error: error.message,
      });
    }
  }
}
