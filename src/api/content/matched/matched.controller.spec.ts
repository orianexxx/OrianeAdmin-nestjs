import { Test, TestingModule } from '@nestjs/testing';
import { MatchedController } from './matched.controller';

describe('MatchedController', () => {
  let controller: MatchedController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MatchedController],
    }).compile();

    controller = module.get<MatchedController>(MatchedController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
