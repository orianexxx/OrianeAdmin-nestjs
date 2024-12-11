import { Test, TestingModule } from '@nestjs/testing';
import { ProtectedContentService } from './protected.service';

describe('ProtectedService', () => {
  let service: ProtectedContentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ProtectedContentService],
    }).compile();

    service = module.get<ProtectedContentService>(ProtectedContentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
