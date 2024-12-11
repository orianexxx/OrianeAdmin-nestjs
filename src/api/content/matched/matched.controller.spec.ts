import { Test, TestingModule } from '@nestjs/testing';
import { MatchedContentController } from './matched.controller';

describe('MatchedController', () => {
  let controller: MatchedContentController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MatchedContentController],
    }).compile();

    controller = module.get<MatchedContentController>(MatchedContentController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
