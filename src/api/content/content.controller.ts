import {
  Controller,
  Get,
  Post,
  Param,
  Logger,
  Query,
  Body,
  Delete,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ContentService } from './content.service';
import {
  GetAllContentDto,
  GetAllContentResponseDto,
} from './dto/get-all-content.dto';
import {
  AddMonitoredContentDto,
  AddMonitoredContentResponseDto,
} from './dto/add-monitored-content.dto';
import {
  RefreshContentResponseDto,
  RefreshContentByCodeDto,
} from './dto/refresh-content.dto';
import { MediaFetchByIdDto, MediaFetchByCodeDto } from './dto/media-fetch.dto';
import { GetFramesImageDto } from './dto/get-frames-image.dto';

@ApiTags('Instagram Contents')
@ApiBearerAuth()
@Controller('content')
export class ContentController {
  private readonly logger = new Logger(ContentController.name);

  constructor(private readonly contentService: ContentService) {}

  @Get('all')
  async getAllContent(
    @Query() query: GetAllContentDto,
  ): Promise<GetAllContentResponseDto> {
    return this.contentService.getAllContent(query);
  }

  @Get('all/count')
  async getContentCount(): Promise<number> {
    return this.contentService.getContentCount();
  }

  @Get('all/monitored/count')
  async getMonitoredContentCount() {
    return this.contentService.getMonitoredContentCount();
  }
  @Get('all/watched/count')
  async getWatchedContentCount(): Promise<number> {
    return this.contentService.getWatchedContentCount();
  }

  @Get('all/downloaded/count')
  async getDownloadedVideosCount(): Promise<number> {
    return await this.contentService.getDownloadedVideosCount();
  }

  @Get('all/extracted/count')
  async getExtractedVideosCount(): Promise<number> {
    return await this.contentService.getExtractedVideosCount();
  }

  @Post('add-monitored-content')
  async addMonitoredContent(
    @Body() addMonitoredContentDto: AddMonitoredContentDto,
  ): Promise<AddMonitoredContentResponseDto> {
    return this.contentService.addMonitoredContent(addMonitoredContentDto);
  }

  @Get('refresh-content/:code')
  async refreshContentByCode(
    @Param('code') code: string,
  ): Promise<RefreshContentResponseDto> {
    const refreshContentByCodeDto: RefreshContentByCodeDto = { code };
    return await this.contentService.refreshContentByCode(
      refreshContentByCodeDto,
    );
  }

  @Get('get-image/buffer/:id_code')
  async getPortraitImage(@Param('id_code') id_code: string): Promise<Buffer> {
    if (id_code.length > 22) {
      const mediaFetchByIdDto: MediaFetchByIdDto = { id: id_code };
      return await this.contentService.getImageById(mediaFetchByIdDto);
    } else {
      const mediaFetchByCodeDto: MediaFetchByCodeDto = { code: id_code };
      return await this.contentService.getImageByCode(mediaFetchByCodeDto);
    }
  }

  @Get('get-image/url/:id_code')
  async getImageUrl(@Param('id_code') id_code: string): Promise<string> {
    if (id_code.length > 22) {
      const mediaFetchByIdDto: MediaFetchByIdDto = { id: id_code };
      return await this.contentService.getImageUrlById(mediaFetchByIdDto);
    } else {
      const mediaFetchByCodeDto: MediaFetchByCodeDto = { code: id_code };
      return await this.contentService.getImageUrlByCode(mediaFetchByCodeDto);
    }
  }

  @Get('get-video/buffer/:id_code')
  async getVideo(@Param('id_code') id_code: string): Promise<Buffer> {
    if (id_code.length > 28) {
      const mediaFetchByIdDto: MediaFetchByIdDto = { id: id_code };
      return await this.contentService.getVideoById(mediaFetchByIdDto);
    } else {
      const mediaFetchByCodeDto: MediaFetchByCodeDto = { code: id_code };
      return await this.contentService.getVideoByCode(mediaFetchByCodeDto);
    }
  }

  @Get('get-video/url/:id_code')
  async getVideoUrl(@Param('id_code') id_code: string): Promise<string> {
    if (id_code.length > 28) {
      const mediaFetchByIdDto: MediaFetchByIdDto = { id: id_code };
      return await this.contentService.getVideoUrlById(mediaFetchByIdDto);
    } else {
      const mediaFetchByCodeDto: MediaFetchByCodeDto = { code: id_code };
      return await this.contentService.getVideoUrlByCode(mediaFetchByCodeDto);
    }
  }

  @Get('get-published-date/:code')
  async getPublishDateByCode(
    @Param('code') code: string,
  ): Promise<Date | null> {
    const mediaFetchByCodeDto: MediaFetchByCodeDto = { code };
    return await this.contentService.getPublishDateByCode(mediaFetchByCodeDto);
  }

  @Get('get-frames-image/:code/:frame_number')
  async getFramesImage(
    @Param('code') code: string,
    @Param('frame_number', ParseIntPipe) frame_number: number,
  ): Promise<string> {
    const getFramesImageDto: GetFramesImageDto = {
      code,
      frameNumber: frame_number,
    };
    return await this.contentService.getFramesImage(getFramesImageDto);
  }

  @Delete('code/:code')
  async deleteContent(@Param('code') code: string): Promise<void> {
    const mediaFetchByCodeDto: MediaFetchByCodeDto = { code };
    return await this.contentService.deleteContent(mediaFetchByCodeDto);
  }

  @Delete('id/:id')
  async deleteContentById(@Param('id') id: string): Promise<void> {
    const mediaFetchByIdDto: MediaFetchByIdDto = { id };
    return await this.contentService.deleteContentById(mediaFetchByIdDto);
  }
}
