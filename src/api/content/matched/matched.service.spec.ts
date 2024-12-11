import { Test, TestingModule } from '@nestjs/testing';
import { MatchedService } from './matched.service';

describe('MatchedService', () => {
  let service: MatchedService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MatchedService],
    }).compile();

    service = module.get<MatchedService>(MatchedService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
