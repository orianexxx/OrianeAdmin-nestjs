import { Test, TestingModule } from '@nestjs/testing';
import { MatchedContentService } from './matched.service';

describe('MatchedService', () => {
  let service: MatchedContentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MatchedContentService],
    }).compile();

    service = module.get<MatchedContentService>(MatchedContentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
