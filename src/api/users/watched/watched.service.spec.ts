import { Test, TestingModule } from '@nestjs/testing';
import { WatchedUsersService } from './watched.service';

describe('WatchedService', () => {
  let service: WatchedUsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WatchedUsersService],
    }).compile();

    service = module.get<WatchedUsersService>(WatchedUsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
