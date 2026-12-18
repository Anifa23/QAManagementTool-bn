import { Module } from '@nestjs/common';
import { TestCaseModule } from '../test-case/test-case.module';
import { BugController } from './v1/controllers/bug.controller';
import { BugService } from './v1/services/bug.service';

@Module({
  imports: [TestCaseModule],
  controllers: [BugController],
  providers: [BugService],
  exports: [BugService],
})
export class BugModule {}
