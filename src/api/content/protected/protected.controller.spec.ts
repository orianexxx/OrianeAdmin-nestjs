import { Test, TestingModule } from '@nestjs/testing';
import { ProtectedContentController } from './protected.controller';

describe('ProtectedController', () => {
  let controller: ProtectedContentController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProtectedContentController],
    }).compile();

    controller = module.get<ProtectedContentController>(
      ProtectedContentController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
