import { Test, TestingModule } from '@nestjs/testing';
import { WatchedUsersController } from './watched.controller';

describe('WatchedController', () => {
  let controller: WatchedUsersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WatchedUsersController],
    }).compile();

    controller = module.get<WatchedUsersController>(WatchedUsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
