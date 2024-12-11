import { Test, TestingModule } from '@nestjs/testing';
import { ProtectedUsersController } from './protected.controller';

describe('ProtectedController', () => {
  let controller: ProtectedUsersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProtectedUsersController],
    }).compile();

    controller = module.get<ProtectedUsersController>(ProtectedUsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
