import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HikerApiClientService } from '../hiker-api-client/hiker-api-client.service';
import { OrianeUser } from '../../entities/oriane-user.entity';
import {
  SearchAccountsByKeywordDto,
  SearchAccountResult,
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
}
