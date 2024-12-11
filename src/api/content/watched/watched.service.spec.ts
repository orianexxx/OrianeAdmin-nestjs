import { Test, TestingModule } from '@nestjs/testing';
import { WatchedContentService } from './watched.service';

describe('WatchedService', () => {
  let service: WatchedContentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WatchedContentService],
    }).compile();

    service = module.get<WatchedContentService>(WatchedContentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
