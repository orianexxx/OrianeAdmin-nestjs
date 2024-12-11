import { Test, TestingModule } from '@nestjs/testing';
import { WatchedContentController } from './watched.controller';

describe('WatchedController', () => {
  let controller: WatchedContentController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WatchedContentController],
    }).compile();

    controller = module.get<WatchedContentController>(WatchedContentController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
