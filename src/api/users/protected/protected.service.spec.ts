import { Test, TestingModule } from '@nestjs/testing';
import { ProtectedUsersService } from './protected.service';

describe('ProtectedService', () => {
  let service: ProtectedUsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ProtectedUsersService],
    }).compile();

    service = module.get<ProtectedUsersService>(ProtectedUsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
