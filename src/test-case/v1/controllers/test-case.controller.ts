import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { uuidParam } from '../../../common/pipes/uuid-param.pipe';
import { PROJECT_NOT_FOUND } from '../../../common/utils/project-scope';
import { User } from '../../../generated/prisma/client';
import {
  CreateTestCaseDto,
  ListTestCasesDto,
  RecordedResultDto,
  RecordResultDto,
  TestCaseDetailDto,
  TestCaseDto,
  toTestCaseDto,
  UpdateTestCaseDto,
} from '../dtos/test-case.dto';
import { TEST_NOT_FOUND, TestCaseService } from '../services/test-case.service';

@ApiTags('tests')
@ApiBearerAuth('access-token')
@Controller()
export class TestCaseController {
  constructor(private readonly tests: TestCaseService) {}

  @Get('projects/:id/tests')
  @ZodResponse({ type: [TestCaseDto] })
  async list(
    @Param('id', uuidParam(PROJECT_NOT_FOUND)) projectId: string,
    @Query() filter: ListTestCasesDto,
  ) {
    return (await this.tests.list(projectId, filter)).map(toTestCaseDto);
  }

  @Post('projects/:id/tests')
  @ZodResponse({ status: 201, type: TestCaseDto })
  async create(
    @Param('id', uuidParam(PROJECT_NOT_FOUND)) projectId: string,
    @Body() body: CreateTestCaseDto,
  ) {
    return toTestCaseDto(await this.tests.create(projectId, body));
  }

  @Get('tests/:id')
  @ZodResponse({ type: TestCaseDetailDto })
  async detail(@Param('id', uuidParam(TEST_NOT_FOUND)) id: string) {
    const { runs, ...test } = await this.tests.detail(id);
    return {
      ...toTestCaseDto(test),
      steps: test.steps,
      expected: test.expected,
      code: test.code,
      runs: runs.map((run) => ({
        id: run.id,
        result: run.result,
        by: run.byUser,
        byRunner: run.byRunner,
        durationMs: run.durationMs,
        error: run.error,
        createdAt: run.createdAt.toISOString(),
      })),
    };
  }

  @Patch('tests/:id')
  @ZodResponse({ type: TestCaseDto })
  async update(
    @Param('id', uuidParam(TEST_NOT_FOUND)) id: string,
    @Body() body: UpdateTestCaseDto,
  ) {
    return toTestCaseDto(await this.tests.update(id, body));
  }

  @Delete('tests/:id')
  @HttpCode(204)
  async remove(
    @Param('id', uuidParam(TEST_NOT_FOUND)) id: string,
    @CurrentUser() actor: User,
  ): Promise<void> {
    await this.tests.remove(id, actor);
  }

  @Post('tests/:id/results')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: RecordedResultDto })
  async record(
    @Param('id', uuidParam(TEST_NOT_FOUND)) id: string,
    @Body() body: RecordResultDto,
    @CurrentUser() actor: User,
  ) {
    const { test, bugDraft } = await this.tests.recordByHand(
      id,
      body.result,
      actor,
    );
    return { test: toTestCaseDto(test), bugDraft };
  }
}
