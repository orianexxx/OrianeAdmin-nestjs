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
  ApiConsumes,
  ApiProduces,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { SearchAccountsService } from './search-accounts.service';

import {
  SearchAccountsByKeywordDto,

} from './dto/search-accounts.dto';

@ApiTags('Search For Accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('search-accounts/instagram/')
export class SearchAccountsController {
  private readonly logger = new Logger(SearchAccountsController.name);

  constructor(
    private readonly searchAccountsService: SearchAccountsService,
  ) {}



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






}
