import { Module } from '@nestjs/common';
import { TestCaseController } from './v1/controllers/test-case.controller';
import { TestCaseService } from './v1/services/test-case.service';

@Module({
  controllers: [TestCaseController],
  providers: [TestCaseService],
  exports: [TestCaseService],
})
export class TestCaseModule {}
