import { 
  Controller, 
  Post, 
  Body, 
  Get, 
  HttpStatus,
  Logger,
  UseGuards,
  Res
} from '@nestjs/common';
import { Response } from 'express';
import { 
  ApiTags, 
  ApiOperation, 
  ApiResponse, 
  ApiBearerAuth,
  ApiConsumes,
  ApiProduces
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { SearchAccountsService } from './search-accounts.service';
import { 
  SearchAccountsByKeywordDto, 
  BulkSearchAccountsDto,
  BulkSearchResponse
} from './dto/search-accounts.dto';

@ApiTags('search-accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/search-accounts')
export class SearchAccountsController {
  private readonly logger = new Logger(SearchAccountsController.name);

  constructor(
    private readonly searchAccountsService: SearchAccountsService,
  ) {}

  @Post('search-keyword')
  @ApiOperation({ 
    summary: 'Search accounts by single keyword',
    description: 'Search for Instagram accounts using a single keyword via Hiker API' 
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
    
    const results = await this.searchAccountsService.searchAccountsByKeyword(dto);
    
    return {
      success: true,
      data: {
        keyword: dto.keyword,
        count: results.length,
        accounts: results
      },
      message: `Found ${results.length} accounts for keyword "${dto.keyword}"`
    };
  }

  @Post('bulk-search')
  @ApiOperation({
    summary: 'Bulk search accounts with filtering and watchlist integration',
    description: 'Search multiple keywords, apply filters (>10K followers, not private, posted in last 30 days), and automatically add qualifying accounts to watchlist with tags'
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Successfully completed bulk search and filtering',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid keywords or filter parameters',
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'Failed to complete bulk search',
  })
  async bulkSearchAccounts(@Body() dto: BulkSearchAccountsDto): Promise<{
    success: boolean;
    data: BulkSearchResponse;
    message: string;
  }> {
    this.logger.log(`Received bulk search request for ${dto.keywords.length} keywords`);
    
    const results = await this.searchAccountsService.bulkSearchAccounts(dto);
    
    return {
      success: true,
      data: results,
      message: `Processed ${results.totalKeywordsSearched} keywords, found ${results.totalAccountsFound} accounts, ${results.totalAccountsFiltered} passed filters, ${results.accountsAddedToWatchlist} added to watchlist, ${results.accountsWithUpdatedTags} had tags updated`
    };
  }

  @Post('bulk-search-csv')
  @ApiOperation({
    summary: 'Bulk search accounts and download results as CSV',
    description: 'Same as bulk search but returns the results as a downloadable CSV file'
  })
  @ApiConsumes('application/json')
  @ApiProduces('text/csv')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'CSV file with filtered accounts',
    headers: {
      'Content-Type': { description: 'text/csv' },
      'Content-Disposition': { description: 'attachment; filename=filtered-accounts.csv' }
    }
  })
  async bulkSearchAccountsCsv(
    @Body() dto: BulkSearchAccountsDto,
    @Res() res: Response
  ): Promise<void> {
    this.logger.log(`Received bulk search CSV request for ${dto.keywords.length} keywords`);
    
    // Force CSV generation
    dto.returnAsCsv = true;
    
    const results = await this.searchAccountsService.bulkSearchAccounts(dto);
    
    if (!results.csvData) {
      res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Failed to generate CSV data'
      });
      return;
    }

    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `filtered-accounts-${timestamp}.csv`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.status(HttpStatus.OK).send(results.csvData);
  }

  @Get('keyword-suggestions')
  @ApiOperation({
    summary: 'Get keyword suggestions',
    description: 'Get a list of common keywords that can be used for account searching'
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Successfully retrieved keyword suggestions',
  })
  async getKeywordSuggestions() {
    this.logger.log('Received request for keyword suggestions');
    
    const suggestions = await this.searchAccountsService.getKeywordSuggestions();
    
    return {
      success: true,
      data: {
        keywords: suggestions,
        count: suggestions.length
      },
      message: `Retrieved ${suggestions.length} keyword suggestions`
    };
  }

  @Get('health')
  @ApiOperation({
    summary: 'Health check for search accounts service',
    description: 'Check if the search accounts service is working properly'
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Service is healthy',
  })
  async healthCheck() {
    return {
      success: true,
      data: {
        service: 'search-accounts',
        status: 'healthy',
        timestamp: new Date().toISOString()
      },
      message: 'Search accounts service is running'
    };
  }
}
